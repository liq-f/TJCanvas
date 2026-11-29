/**
 * 教务处（1.tongji.edu.cn）数据层。
 *
 * 与 Canvas 不同，教务处的接口不是 OAuth 令牌，而是前端从
 * sessionStorage 里取 `sessionid` 放到 `X-Token` 请求头里。这个 sessionid
 * 由页面自己完成 SSO code→sessionid 的交换后写入，所以我们在原生层
 * 用隐藏 WebView 打开一次首页，再把 sessionStorage 读出来（TjAuth.jwLogin）。
 *
 * 已知接口（来自 1.tongji 前端 bundle）：
 *   GET /api/sessionservice/session/getSessionUser          → data.user.uid
 *   GET /api/baseresservice/schoolCalendar/currentTermCalendar?flag=0
 *   GET /api/baseresservice/schoolCalendar/detail?id=<calendarId>
 *   GET /api/electionservice/reportManagement/getStudentTimetab?calendarId=&week=
 *   GET /api/scoremanageservice/scoreGrades/queryMyGrades?studentId=<uid>
 */
import { CapacitorHttp } from '@capacitor/core';
import { tjAuth } from './tjAuth';

export const JW_BASE = 'https://1.tongji.edu.cn';

export class JwError extends Error {
  code: string;
  constructor(message: string, code = 'jw_error') {
    super(message);
    this.name = 'JwError';
    this.code = code;
  }
}

/* ------------------------------- 底层请求 ------------------------------- */

type JwResp<T> = { code?: number; msg?: string; message?: string; data: T };

let tokenCache = '';

async function ensureToken(force = false): Promise<string> {
  if (!force && tokenCache) return tokenCache;
  if (!force) {
    try {
      const r = await tjAuth.jwToken();
      if (r.token) {
        tokenCache = r.token;
        return tokenCache;
      }
    } catch {
      /* 插件不可用，走下面的 jwLogin */
    }
  }
  const r = await tjAuth.jwLogin();
  if (!r.token) throw new JwError('没有拿到教务处会话', 'no_session');
  tokenCache = r.token;
  return tokenCache;
}

/** 从原生 CookieStore 里取 1.tongji 的 cookie 串（拿不到就返回空串） */
let cookieCache = '';
async function jwCookie(): Promise<string> {
  if (cookieCache) return cookieCache;
  try {
    const r = await tjAuth.session();
    cookieCache = r?.cookies?.['https://1.tongji.edu.cn/'] || '';
  } catch {
    cookieCache = '';
  }
  return cookieCache;
}

export async function clearJwSession(): Promise<void> {
  cookieCache = '';
  tokenCache = '';
  try {
    await tjAuth.clearJwToken();
  } catch {
    /* 忽略 */
  }
}

async function jwGet<T>(path: string, retried = false): Promise<T> {
  const token = await ensureToken();
  const sep = path.includes('?') ? '&' : '?';
  const url = `${JW_BASE}${path}${sep}_t=${Date.now()}`;
  const headers: Record<string, string> = {
    // 官方前端用 X-Token 传 sessionid；部分第三方客户端靠 Cookie。
    // 两条都带上，成本为零，能规避「到底哪条是主路」的不确定性。
    'X-Token': token,
    Accept: 'application/json, text/plain, */*',
  };
  const cookie = await jwCookie();
  if (cookie) headers.Cookie = cookie;
  const res = await CapacitorHttp.get({
    url,
    headers,
    connectTimeout: 20000,
    readTimeout: 45000,
  });

  const body = typeof res.data === 'string' ? safeJson(res.data) : res.data;

  // 会话失效：换一次 token 再重试
  if (!retried && (res.status === 401 || res.status === 403 || isSessionDead(body))) {
    await ensureToken(true);
    return jwGet<T>(path, true);
  }

  if (res.status >= 400) {
    throw new JwError(`教务处返回 ${res.status}`, 'http_' + res.status);
  }
  if (!body || typeof body !== 'object') {
    throw new JwError('教务处返回了无法解析的数据', 'bad_body');
  }
  const b = body as JwResp<T>;
  if (b.code !== undefined && b.code !== 200 && b.code !== 0) {
    throw new JwError(b.msg || b.message || `教务处错误 ${b.code}`, 'code_' + b.code);
  }
  return b.data;
}

/** POST（部分接口是 POST + JSON body；method='get' 时把 body 拼成 query） */
async function jwPost<T>(
  path: string,
  body?: unknown,
  method: 'post' | 'get' = 'post',
  retried = false
): Promise<T> {
  const token = await ensureToken();
  let url = `${JW_BASE}${path}`;
  const sep = path.includes('?') ? '&' : '?';
  url += `${sep}_t=${Date.now()}`;
  const headers: Record<string, string> = {
    'X-Token': token,
    Accept: 'application/json, text/plain, */*',
    'Content-Type': 'application/json;charset=UTF-8',
  };
  const cookie = await jwCookie();
  if (cookie) headers.Cookie = cookie;
  const res =
    method === 'get'
      ? await CapacitorHttp.get({ url, headers, connectTimeout: 20000, readTimeout: 45000 })
      : await CapacitorHttp.request({
          url,
          method: 'POST',
          headers,
          data: body,
          connectTimeout: 20000,
          readTimeout: 45000,
        });
  const parsed = typeof res.data === 'string' ? safeJson(res.data) : res.data;
  if (!retried && (res.status === 401 || res.status === 403 || isSessionDead(parsed))) {
    await ensureToken(true);
    return jwPost<T>(path, body, method, true);
  }
  if (res.status >= 400) throw new JwError(`教务处返回 ${res.status}`, 'http_' + res.status);
  if (!parsed || typeof parsed !== 'object') {
    throw new JwError('教务处返回了无法解析的数据', 'bad_body');
  }
  const b = parsed as JwResp<T>;
  if (b.code !== undefined && b.code !== 200 && b.code !== 0) {
    throw new JwError(b.msg || b.message || `教务处错误 ${b.code}`, 'code_' + b.code);
  }
  return b.data;
}

function safeJson(s: string): unknown {
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
}

function isSessionDead(body: unknown): boolean {
  if (!body || typeof body !== 'object') return false;
  const b = body as { code?: number; msg?: string };
  if (b.code === 401 || b.code === 403 || b.code === 1001) return true;
  const m = (b.msg || '') + '';
  return /未登录|登录超时|token/i.test(m) && /失效|过期|无效|error/i.test(m);
}

/* ------------------------------- 会话与校历 ------------------------------- */

export type JwUser = { uid: string; name?: string; studentCode?: string };

export async function getSessionUser(): Promise<JwUser | null> {
  try {
    const d = await jwGet<{ user?: { uid?: string; name?: string; studentCode?: string } }>(
      '/api/sessionservice/session/getSessionUser'
    );
    const u = d?.user;
    if (!u?.uid) return null;
    return { uid: String(u.uid), name: u.name, studentCode: u.studentCode };
  } catch {
    return null;
  }
}

export type CalendarInfo = {
  id: number;
  year: number;
  term: number;
  beginDay: number;
  endDay: number;
  weekNum: number;
  teachingWeekStart: number;
  teachingWeekEnd: number;
  currentWeek: number;
};

export async function getCurrentCalendar(): Promise<CalendarInfo> {
  const d = await jwGet<{
    schoolCalendar?: Record<string, unknown>;
    week?: number;
  }>('/api/baseresservice/schoolCalendar/currentTermCalendar?flag=0');
  const sc = d?.schoolCalendar as Record<string, number> | undefined;
  if (!sc || sc.id === undefined) throw new JwError('没有取到当前学期的校历', 'no_calendar');
  return {
    id: Number(sc.id),
    year: Number(sc.year),
    term: Number(sc.term),
    beginDay: Number(sc.beginDay),
    endDay: Number(sc.endDay),
    weekNum: Number(sc.weekNum) || 20,
    teachingWeekStart: Number(sc.teachingWeekStart) || 1,
    teachingWeekEnd: Number(sc.teachingWeekEnd) || Number(sc.weekNum) || 20,
    currentWeek: Number(d?.week) || 1,
  };
}

export type ClassNode = { node: number; begin: string; end: string };

export async function getClassNodes(calendarId: number): Promise<ClassNode[]> {
  try {
    const d = await jwGet<{
      noWeekendWorkTimes?: { classNode?: number; beginTime?: string; endTime?: string }[];
      weekendWorkTimes?: { classNode?: number; beginTime?: string; endTime?: string }[];
    }>(`/api/baseresservice/schoolCalendar/detail?id=${calendarId}`);
    const list = [...(d?.noWeekendWorkTimes || []), ...(d?.weekendWorkTimes || [])];
    const seen = new Set<number>();
    const out: ClassNode[] = [];
    for (const n of list) {
      const node = Number(n.classNode);
      if (!node || seen.has(node)) continue;
      seen.add(node);
      out.push({ node, begin: n.beginTime || '', end: n.endTime || '' });
    }
    return out.sort((a, b) => a.node - b.node);
  } catch {
    return [];
  }
}

/* --------------------------------- 课表 --------------------------------- */

export type ClassSlot = {
  /** 1=周一 … 7=周日 */
  day: number;
  /** 起始节次（1 起） */
  start: number;
  end: number;
  name: string;
  teacher: string;
  room: string;
  code: string;
  /** 格子里的原始文本 */
  raw: string;
  campus: number;
  week: number;
};

type RawSlot = {
  dayOfWeek?: number;
  timeStart?: number;
  timeEnd?: number;
  value?: string;
  campus?: number | string;
  campusI18n?: string;
  courseCode?: string;
  courseName?: string;
  teacherName?: string;
  roomName?: string;
};

function normSlot(r: RawSlot, week: number): ClassSlot | null {
  const day = Number(r.dayOfWeek);
  const start = Number(r.timeStart);
  const end = Number(r.timeEnd) || start;
  if (!day || !start) return null;
  const name = (r.courseName || '').trim() || (r.value || '').trim();
  if (!name) return null;
  return {
    day,
    start,
    end,
    name,
    teacher: (r.teacherName || '').trim(),
    room: (r.roomName || '').trim(),
    code: (r.courseCode || '').trim(),
    raw: (r.value || '').trim(),
    campus: Number(r.campus) || 0,
    week,
  };
}

/** 拉某一周的课表 */
export async function getWeekTimetable(calendarId: number, week: number): Promise<ClassSlot[]> {
  const d = await jwGet<RawSlot[] | { list?: RawSlot[] }>(
    `/api/electionservice/reportManagement/getStudentTimetab?calendarId=${calendarId}&week=${week}`
  );
  const arr = Array.isArray(d) ? d : Array.isArray((d as { list?: RawSlot[] })?.list) ? (d as { list: RawSlot[] }).list : [];
  return arr.map((r) => normSlot(r, week)).filter((x): x is ClassSlot => Boolean(x));
}

/** findStudentTimetab 返回的课程对象（一次拿全学期，带 weeks 数组） */
type RawCourse = {
  courseName?: string;
  courseCode?: string;
  newCourseCode?: string;
  teacherName?: string;
  campusI18n?: string;
  timeTableList?: {
    dayOfWeek?: number;
    timeStart?: number;
    timeEnd?: number;
    weeks?: number[];
    roomIdI18n?: string;
    roomLable?: string;
    roomId?: string;
    teacherName?: string;
    campusI18n?: string;
  }[];
};

const slotKey = (s: ClassSlot) => `${s.day}|${s.start}|${s.end}|${s.name}|${s.room}`;

/**
 * 一次请求拿全学期（官方前端 findStudentTimetab，带 weeks 数组）。
 * 失败返回 null，交给按周遍历兜底 —— 线上两个接口到底哪个可用无法离线确认，
 * 所以两条路都实现，运行时自动降级。
 */
async function getSemesterTimetable(
  calendarId: number
): Promise<{ slots: ClassSlot[]; weeks: Map<string, number[]> } | null> {
  try {
    const d = await jwGet<RawCourse[] | { list?: RawCourse[] }>(
      `/api/electionservice/reportManagement/findStudentTimetab?calendarId=${calendarId}`
    );
    const arr = Array.isArray(d) ? d : Array.isArray((d as { list?: RawCourse[] })?.list) ? (d as { list: RawCourse[] }).list : [];
    if (!arr.length) return null;
    const merged = new Map<string, ClassSlot>();
    const weekMap = new Map<string, number[]>();
    for (const c of arr) {
      const name = (c.courseName || '').trim();
      if (!name) continue;
      for (const t of c.timeTableList || []) {
        const day = Number(t.dayOfWeek);
        const start = Number(t.timeStart);
        if (!day || !start) continue;
        const slot: ClassSlot = {
          day,
          start,
          end: Number(t.timeEnd) || start,
          name,
          teacher: (t.teacherName || c.teacherName || '').trim(),
          room: (t.roomIdI18n || t.roomLable || t.roomId || '').trim(),
          code: String(c.newCourseCode || c.courseCode || '').trim(),
          raw: '',
          campus: 0,
          week: 0,
        };
        const k = slotKey(slot);
        if (!merged.has(k)) merged.set(k, slot);
        const arr2 = weekMap.get(k) || [];
        for (const w of t.weeks || []) {
          const n = Number(w);
          if (n && !arr2.includes(n)) arr2.push(n);
        }
        arr2.sort((a, b) => a - b);
        weekMap.set(k, arr2);
      }
    }
    if (!merged.size) return null;
    return {
      slots: [...merged.values()].sort((a, b) => a.day - b.day || a.start - b.start),
      weeks: weekMap,
    };
  } catch {
    return null;
  }
}

/** 拉整学期的课表：先试一次拿全学期，不行再按周遍历 */
export async function getFullTimetable(
  calendarId: number,
  weekNum: number,
  onProgress?: (done: number, total: number) => void
): Promise<{ slots: ClassSlot[]; weeks: Map<string, number[]> }> {
  const fast = await getSemesterTimetable(calendarId);
  if (fast) {
    onProgress?.(weekNum, weekNum);
    return fast;
  }

  const weeks: number[] = [];
  for (let w = 1; w <= Math.min(weekNum, 30); w += 1) weeks.push(w);

  const keyOf = slotKey;
  const merged = new Map<string, ClassSlot>();
  const weekMap = new Map<string, number[]>();
  let done = 0;

  // 并发 4 个，别把教务处打挂
  const queue = [...weeks];
  const workers = new Array(4).fill(0).map(async () => {
    for (;;) {
      const w = queue.shift();
      if (w === undefined) return;
      try {
        const list = await getWeekTimetable(calendarId, w);
        for (const s of list) {
          const k = keyOf(s);
          if (!merged.has(k)) merged.set(k, s);
          const arr = weekMap.get(k) || [];
          if (!arr.includes(w)) arr.push(w);
          weekMap.set(k, arr);
        }
      } catch {
        /* 单周失败不影响整体 */
      }
      done += 1;
      onProgress?.(done, weeks.length);
    }
  });
  await Promise.all(workers);

  const slots = [...merged.values()].sort((a, b) => a.day - b.day || a.start - b.start);
  return { slots, weeks: weekMap };
}

/* --------------------------------- 成绩 --------------------------------- */

export type JwGrade = {
  name: string;
  code: string;
  /** 百分制；五级制课程可能是 null */
  score: number | null;
  /** 原始成绩文字，如「优秀」「通过」 */
  scoreText: string;
  gradePoint: number | null;
  credits: number;
  kind: string;
  passed: boolean;
  termName: string;
  termCode: string;
};

type RawGradeTerm = {
  termcode?: string | number;
  termName?: string;
  averagePoint?: number;
  creditInfo?: {
    courseName?: string;
    courseCode?: string | number;
    newCourseCode?: string | number;
    score?: number | string;
    gradePoint?: number | string;
    credit?: number | string;
    scoreEaxmTypeI18n?: string;
    courseLabName?: string;
    isPass?: boolean;
  }[];
};

export type JwGrades = {
  terms: JwGrade[];
  totalGradePoint: number;
  actualCredit: number;
  failingCredits: number;
  /** 按学期分组，方便按学期筛选 */
  byTerm: { termName: string; termCode: string; averagePoint: number; items: JwGrade[] }[];
};

function numOrNull(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export async function getMyGrades(studentId: string): Promise<JwGrades> {
  const d = await jwGet<{
    term?: RawGradeTerm[];
    totalGradePoint?: number;
    actualCredit?: number;
    failingCredits?: number;
  }>(`/api/scoremanagementservice/scoreGrades/queryMyGrades?studentId=${encodeURIComponent(studentId)}`);

  const terms: JwGrade[] = [];
  const byTerm: JwGrades['byTerm'] = [];

  for (const t of d?.term || []) {
    const items: JwGrade[] = [];
    for (const c of t.creditInfo || []) {
      const raw = c.score;
      const score = numOrNull(raw);
      const item: JwGrade = {
        name: String(c.courseName ?? '').trim(),
        code: String(c.newCourseCode || c.courseCode || '').trim(),
        score,
        scoreText: score === null ? String(raw ?? '').trim() : '',
        gradePoint: numOrNull(c.gradePoint),
        credits: numOrNull(c.credit) || 0,
        kind: String(c.scoreEaxmTypeI18n || c.courseLabName || '').trim(),
        passed: c.isPass !== false,
        termName: String(t.termName ?? '').trim(),
        termCode: String(t.termcode ?? '').trim(),
      };
      if (!item.name) continue;
      items.push(item);
      terms.push(item);
    }
    byTerm.push({
      termName: String(t.termName ?? '').trim(),
      termCode: String(t.termcode ?? '').trim(),
      averagePoint: numOrNull(t.averagePoint) || 0,
      items,
    });
  }

  return {
    terms,
    totalGradePoint: numOrNull(d?.totalGradePoint) || 0,
    actualCredit: numOrNull(d?.actualCredit) || 0,
    failingCredits: numOrNull(d?.failingCredits) || 0,
    byTerm,
  };
}

/* --------------------------- 通知公告（1 系统） --------------------------- */

export type JwNotice = {
  id: number;
  title: string;
  publishTime: string;
  author?: string;
  read: boolean;
  top?: boolean;
  content?: string;
};

type RawNotice = {
  id?: number;
  msgId?: number;
  msgTitle?: string;
  msgPublishTime?: string;
  markReadStatus?: boolean;
  marReadStatus?: boolean;
  topStatus?: number;
  createUser?: string;
  title?: string;
  publishTime?: string;
  content?: string;
};

/** 教务处通知正文常把整张长图 base64 内联（单条能到 9MB），
 *  直接塞进 DOM 会卡住十几秒，这里把 data: 图换成一句提示。 */
function trimContent(html: string | undefined): string | undefined {
  if (!html) return html;
  let out = html.replace(/<img[^>]*src="data:[^"]*"[^>]*>/gi, '<p>（这条通知里有图片，请在教务处查看）</p>');
  if (out.length > 400000) out = out.slice(0, 400000) + '<p>（正文过长，已截断）</p>';
  return out;
}

function normNotice(r: RawNotice): JwNotice {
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

/** 通知公告列表。msgType: '1' 通知公告 / '2' 系统消息 / '3' 发版通知 */
export async function getNotices(
  pageNum = 1,
  pageSize = 20,
  msgType = '1'
): Promise<{ total: number; list: JwNotice[] }> {
  const d = await jwPost<{ total_?: number; list?: RawNotice[] }>(
    '/api/commonservice/workbenchMsg/queryAllWorkbenchMsg',
    { msgType, pageSize_: pageSize, pageNum_: pageNum }
  );
  return {
    total: Number(d?.total_ || 0),
    list: (d?.list || []).map(normNotice).filter((n) => n.title),
  };
}

/** 通知详情（正文是富文本 HTML） */
export async function getNoticeDetail(id: number): Promise<JwNotice> {
  const d = await jwPost<RawNotice>(
    `/api/commonservice/commonMsgPublish/findCommonMsgPublishById?id=${id}`,
    undefined,
    'get'
  );
  return normNotice(d || {});
}
