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

async function jwGet(path) {
  const cfg = getConfig();
  if (!cfg.jw?.token) throw new JwError('还没有教务处会话，请先登录', 'no_session');
  const sep = path.includes('?') ? '&' : '?';
  const url = `${JW_BASE}${path}${sep}_t=${Date.now()}`;
  const res = await fetch(url, { headers: authHeaders() });
  const text = await res.text();
  let body = null;
  try {
    body = JSON.parse(text);
  } catch {
    body = null;
  }
  if (res.status === 401 || res.status === 403) {
    clearJwSession();
    throw new JwError('教务处会话已失效，请重新登录', 'session_dead');
  }
  if (!res.ok) throw new JwError(`教务处返回 ${res.status}`, 'http_' + res.status);
  if (!body || typeof body !== 'object') throw new JwError('教务处返回了无法解析的数据', 'bad_body');
  if (body.code !== undefined && body.code !== 200 && body.code !== 0) {
    throw new JwError(body.msg || body.message || `教务处错误 ${body.code}`, 'code_' + body.code);
  }
  return body.data;
}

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
