/**
 * 教务处（1.tongji.edu.cn）代理。
 *
 * 桌面端在浏览器里直接请求 1.tongji 会被 CORS 挡住，所以由本地 Express 转发。
 * 鉴权用的是 sessionid（放在 X-Token 头里），这个值在登录流程里从
 * 1.tongji 页面的 sessionStorage 抓到后存进配置。
 */
import { getConfig, saveConfig } from './store.js';

const JW_BASE = 'https://1.tongji.edu.cn';

export class JwError extends Error {
  constructor(message, code = 'jw_error') {
    super(message);
    this.name = 'JwError';
    this.code = code;
  }
}

function authHeaders() {
  const cfg = getConfig();
  const token = cfg.jw?.token || '';
  const cookie = cfg.jw?.cookie || '';
  const h = {
    Accept: 'application/json, text/plain, */*',
    'X-Token': token,
    Referer: `${JW_BASE}/`,
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
  };
  if (cookie) h.Cookie = cookie;
  return h;
}

export function jwStatus() {
  const cfg = getConfig();
  return { token: Boolean(cfg.jw?.token), savedAt: cfg.jw?.savedAt || 0 };
}

export function saveJwSession({ token, cookie }) {
  const cfg = getConfig();
  saveConfig({ jw: { token: token || '', cookie: cookie || '', savedAt: Date.now() } });
  return jwStatus();
}

export function clearJwSession() {
  saveConfig({ jw: { token: '', cookie: '', savedAt: 0 } });
}

async function jwPost(path, body, method = 'post') {
  const cfg = getConfig();
  if (!cfg.jw?.token) throw new JwError('还没有教务处会话，请先登录', 'no_session');
  const sep = path.includes('?') ? '&' : '?';
  const url = `${JW_BASE}${path}${sep}_t=${Date.now()}`;
  const res = await fetch(url, {
    method: method === 'get' ? 'GET' : 'POST',
    headers: { ...authHeaders(), 'Content-Type': 'application/json;charset=UTF-8' },
    body: method === 'get' ? undefined : JSON.stringify(body ?? {}),
  });
  const text = await res.text();
  let parsed = null;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = null;
  }
  if (res.status === 401 || res.status === 403) {
    clearJwSession();
    throw new JwError('教务处会话已失效，请重新登录', 'session_dead');
  }
  if (!res.ok) throw new JwError(`教务处返回 ${res.status}`, 'http_' + res.status);
  if (!parsed || typeof parsed !== 'object') throw new JwError('教务处返回了无法解析的数据', 'bad_body');
  if (parsed.code !== undefined && parsed.code !== 200 && parsed.code !== 0) {
    throw new JwError(parsed.msg || parsed.message || `教务处错误 ${parsed.code}`, 'code_' + parsed.code);
  }
  return parsed.data;
}

/** GET 只是 jwPost 的薄封装（同一套鉴权/重试/错误处理） */
const jwGet = (path) => jwPost(path, undefined, 'get');

/* ------------------------------ 归一化 ------------------------------ */

const slotKey = (s) => `${s.day}|${s.start}|${s.end}|${s.name}|${s.room}`;

function normWeekSlot(r, week) {
  const day = Number(r.dayOfWeek);
  const start = Number(r.timeStart);
  const end = Number(r.timeEnd) || start;
  if (!day || !start) return null;
  const name = String(r.courseName || r.value || '').trim();
  if (!name) return null;
  return {
    day,
    start,
    end,
    name,
    teacher: String(r.teacherName || '').trim(),
    room: String(r.roomName || '').trim(),
    code: String(r.courseCode || '').trim(),
    raw: String(r.value || '').trim(),
    campus: Number(r.campus) || 0,
    week,
  };
}

/** 把 findStudentTimetab 的课程数组摊平成「格子 + 周次」 */
function fromSemester(arr) {
  const slots = new Map();
  const weeks = {};
  for (const c of arr || []) {
    const name = String(c.courseName || '').trim();
    if (!name) continue;
    for (const t of c.timeTableList || []) {
      const day = Number(t.dayOfWeek);
      const start = Number(t.timeStart);
      if (!day || !start) continue;
      const slot = {
        day,
        start,
        end: Number(t.timeEnd) || start,
        name,
        teacher: String(t.teacherName || c.teacherName || '').trim(),
        room: String(t.roomIdI18n || t.roomLable || t.roomId || '').trim(),
        code: String(c.newCourseCode || c.courseCode || '').trim(),
        raw: '',
        campus: 0,
        week: 0,
      };
      const k = slotKey(slot);
      if (!slots.has(k)) slots.set(k, slot);
      const acc = weeks[k] || (weeks[k] = []);
      for (const w of t.weeks || []) {
        const n = Number(w);
        if (n && !acc.includes(n)) acc.push(n);
      }
      acc.sort((a, b) => a - b);
    }
  }
  return {
    slots: [...slots.values()].sort((a, b) => a.day - b.day || a.start - b.start),
    weeks,
  };
}

/** 按周遍历的结果合并 */
function fromWeekly(list) {
  const slots = new Map();
  const weeks = {};
  for (const { week, list: arr } of list) {
    for (const r of arr || []) {
      const slot = normWeekSlot(r, week);
      if (!slot) continue;
      const k = slotKey(slot);
      if (!slots.has(k)) slots.set(k, slot);
      const acc = weeks[k] || (weeks[k] = []);
      if (!acc.includes(week)) acc.push(week);
      acc.sort((a, b) => a - b);
    }
  }
  return {
    slots: [...slots.values()].sort((a, b) => a.day - b.day || a.start - b.start),
    weeks,
  };
}

export { fromSemester, fromWeekly };

export const jw = {
  status: jwStatus,
  save: saveJwSession,
  clear: clearJwSession,
  sessionUser: () => jwGet('/api/sessionservice/session/getSessionUser'),
  calendar: () => jwGet('/api/baseresservice/schoolCalendar/currentTermCalendar?flag=0'),
  classNodes: (calendarId) => jwGet(`/api/baseresservice/schoolCalendar/detail?id=${calendarId}`),
  semesterTimetable: (calendarId) =>
    jwGet(`/api/electionservice/reportManagement/findStudentTimetab?calendarId=${calendarId}`),
  weekTimetable: (calendarId, week) =>
    jwGet(`/api/electionservice/reportManagement/getStudentTimetab?calendarId=${calendarId}&week=${week}`),
  grades: (studentId) =>
    jwGet(`/api/scoremanagementservice/scoreGrades/queryMyGrades?studentId=${encodeURIComponent(studentId)}`),
};

/* ----------------------------- 通知公告 ----------------------------- */

/** 教务处通知正文常把整张长图 base64 内联（单条能到 9MB），
 *  直接塞进 DOM 会卡住十几秒，这里把 data: 图换成一句提示。 */
function trimContent(html) {
  if (!html) return html;
  let out = html.replace(/<img[^>]*src="data:[^"]*"[^>]*>/gi, '<p>（这条通知里有图片，请在教务处查看）</p>');
  if (out.length > 400000) out = out.slice(0, 400000) + '<p>（正文过长，已截断）</p>';
  return out;
}

function normNotice(r = {}) {
  return {
    id: Number(r.msgId ?? r.id ?? 0),
    title: String(r.msgTitle ?? r.title ?? '').trim(),
    publishTime: String(r.msgPublishTime ?? r.publishTime ?? ''),
    author: r.createUser ? String(r.createUser) : undefined,
    read: Boolean(r.markReadStatus ?? r.marReadStatus ?? false),
    top: Number(r.topStatus ?? 0) === 1,
    content: trimContent(r.content),
  };
}

export async function notices(page = 1, size = 20, msgType = '1') {
  const d = await jwPost('/api/commonservice/workbenchMsg/queryAllWorkbenchMsg', {
    msgType,
    pageSize_: Number(size) || 20,
    pageNum_: Number(page) || 1,
  });
  return {
    total: Number(d?.total_ || 0),
    list: (d?.list || []).map(normNotice).filter((n) => n.title),
  };
}

export async function noticeDetail(id) {
  const d = await jwPost(
    `/api/commonservice/commonMsgPublish/findCommonMsgPublishById?id=${id}`,
    undefined,
    'get'
  );
  return normNotice(d || {});
}
