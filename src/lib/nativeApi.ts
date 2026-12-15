/**
 * App 内（原生）数据层。
 *
 * 浏览器里 Canvas API 没有 CORS，必须走 Express 代理；但 App 里没有后端进程，
 * 所以这里用 CapacitorHttp 直连 canvas.tongji.edu.cn —— 原生 HTTP 不受 CORS 限制。
 * 令牌与设置存进 Capacitor Preferences（Android 上是 SharedPreferences）。
 */
import { CapacitorHttp } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import type {
  Announcement,
  AppConfig,
  Assignment,
  Course,
  Dashboard,
  Grade,
} from './api';
import { buildDemo } from './demo';
import { clearJwSession } from './jwApi';
import { needsAction } from './format';
import { CANVAS_ORIGIN, tjAuth, type CookieMap } from './tjAuth';

export const CANVAS_BASE = 'https://canvas.tongji.edu.cn';
export const DEFAULT_REPLAY_URL =
  'https://look.tongji.edu.cn/education/?tenant_code=222#/home?menu_code=C-wdkc,-1';

const K_TOKEN = 'tj.token';
const K_SETTINGS = 'tj.settings';
const K_USER = 'tj.user';
const K_CACHE = 'tj.dash';
const K_SESSION = 'tj.session';
const K_SAVED_USER = 'tj.saveduser';

export type Settings = AppConfig['settings'];

export const DEFAULT_SETTINGS: Settings = {
  theme: 'auto',
  palette: 'tongji',
  ddlHorizonDays: 21,
  hideCompleted: true,
  gpaScale: '5.0',
  notifications: true,
  replayUrl: DEFAULT_REPLAY_URL,
};

type CanvasUser = { id?: number; name: string; short_name?: string; avatar_url?: string | null };

let tokenCache: string | null | undefined;
let settingsCache: Settings | null = null;
let userCache: CanvasUser | null = null;

export async function getToken(): Promise<string | null> {
  if (tokenCache !== undefined) return tokenCache;
  const { value } = await Preferences.get({ key: K_TOKEN });
  tokenCache = value || null;
  return tokenCache;
}

export async function setToken(token: string | null): Promise<void> {
  tokenCache = token;
  if (token) await Preferences.set({ key: K_TOKEN, value: token });
  else await Preferences.remove({ key: K_TOKEN });
  if (!token) {
    userCache = null;
    await Preferences.remove({ key: K_USER });
    await Preferences.remove({ key: K_CACHE });
  }
}

/* -------------------------------- 会话 Cookie ------------------------------ */

let sessionCache: CookieMap | null | undefined;

export async function getSession(): Promise<CookieMap | null> {
  if (sessionCache !== undefined) return sessionCache;
  const { value } = await Preferences.get({ key: K_SESSION });
  if (!value) {
    sessionCache = null;
    return null;
  }
  try {
    sessionCache = JSON.parse(value) as CookieMap;
  } catch {
    sessionCache = null;
  }
  return sessionCache;
}

export async function setSession(cookies: CookieMap | null): Promise<void> {
  sessionCache = cookies;
  if (cookies && Object.keys(cookies).length) {
    await Preferences.set({ key: K_SESSION, value: JSON.stringify(cookies) });
  } else {
    await Preferences.remove({ key: K_SESSION });
    await Preferences.remove({ key: K_USER });
    await Preferences.remove({ key: K_CACHE });
  }
}

/** 有没有可用的登录态（Cookie 或令牌任一） */
export async function isLoggedIn(): Promise<boolean> {
  const [t, s] = await Promise.all([getToken(), getSession()]);
  return Boolean(t) || Boolean(s && s[CANVAS_ORIGIN]);
}

export async function getSettings(): Promise<Settings> {
  if (settingsCache) return settingsCache;
  const { value } = await Preferences.get({ key: K_SETTINGS });
  let parsed: Partial<Settings> = {};
  if (value) {
    try {
      parsed = JSON.parse(value) as Partial<Settings>;
    } catch {
      parsed = {};
    }
  }
  settingsCache = { ...DEFAULT_SETTINGS, ...parsed };
  return settingsCache;
}

export async function saveSettings(patch: Partial<Settings>): Promise<Settings> {
  const next = { ...(await getSettings()), ...patch };
  settingsCache = next;
  await Preferences.set({ key: K_SETTINGS, value: JSON.stringify(next) });
  return next;
}

export async function getUser(): Promise<CanvasUser | null> {
  if (userCache) return userCache;
  const { value } = await Preferences.get({ key: K_USER });
  if (value) {
    try {
      userCache = JSON.parse(value) as CanvasUser;
    } catch {
      userCache = null;
    }
  }
  return userCache;
}

async function setUser(u: CanvasUser | null): Promise<void> {
  userCache = u;
  if (u) await Preferences.set({ key: K_USER, value: JSON.stringify(u) });
  else await Preferences.remove({ key: K_USER });
}

/* ---------------------------------- HTTP ---------------------------------- */

export class CanvasError extends Error {
  status: number;
  /** 业务错误码，界面靠它分辨「令牌失效」和「设备已被占用」 */
  code?: string;
  constructor(message: string, status = 0) {
    super(message);
    this.status = status;
  }
}

function authError(status: number): CanvasError {
  if (status === 401 || status === 403) {
    return new CanvasError('令牌无效或已过期，请重新生成后再试。', status);
  }
  return new CanvasError(`Canvas 返回 ${status}，请稍后重试。`, status);
}

/** 解析 Link 头里的 rel="next" */
function nextLink(headers: Record<string, string>): string | null {
  const raw = headers.link || headers.Link || '';
  if (!raw) return null;
  for (const part of raw.split(',')) {
    if (/rel="?next"?/.test(part)) {
      const m = part.match(/<([^>]+)>/);
      if (m) return m[1];
    }
  }
  return null;
}

type FetchOpts = { params?: Record<string, string | number | string[]>; paginate?: boolean; maxPages?: number };

function buildQuery(params: FetchOpts['params']): string {
  if (!params) return '';
  const sp: string[] = [];
  for (const [k, v] of Object.entries(params)) {
    const vals = Array.isArray(v) ? v : [v];
    for (const one of vals) sp.push(`${encodeURIComponent(k)}=${encodeURIComponent(String(one))}`);
  }
  return sp.length ? `?${sp.join('&')}` : '';
}

async function rawGet(url: string, auth: { token?: string | null; cookie?: string }): Promise<{ status: number; data: unknown; headers: Record<string, string> }> {
  return rawSend('GET', url, auth);
}

/**
 * 从 Cookie 头里抠出 `_csrf_token`。
 *
 * Canvas 用 Cookie 鉴权时，`/api/` 请求只要 `in_app?` 为真就要过 CSRF 校验
 * （见 RequestForgeryProtection#verified_request?）。而 `_csrf_token` 这个
 * cookie 本身就是「已掩码」的 token，服务端拿它跟自己比对必然相等，
 * 所以直接原样放进 X-CSRF-Token 就能过。
 * 用 Bearer token 的请求不走这条路（in_app? 为假，压根不校验）。
 */
function csrfFromCookie(cookie: string): string | null {
  for (const part of cookie.split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    if (part.slice(0, i).trim() === '_csrf_token') {
      const v = part.slice(i + 1).trim();
      return v || null;
    }
  }
  return null;
}

/** 发一个需要鉴权的请求。method 非 GET 时按需带 CSRF 头。 */
async function rawSend(
  method: 'GET' | 'PUT' | 'POST' | 'DELETE',
  url: string,
  auth: { token?: string | null; cookie?: string },
  body?: unknown,
  extra?: Record<string, string>
): Promise<{ status: number; data: unknown; headers: Record<string, string> }> {
  const headers: Record<string, string> = { Accept: 'application/json', ...(extra || {}) };
  if (auth.token) headers.Authorization = `Bearer ${auth.token}`;
  else if (auth.cookie) {
    headers.Cookie = auth.cookie;
    // Cookie 鉴权 + 写请求必须自带 CSRF token，否则 422
    if (method !== 'GET') {
      const t = csrfFromCookie(auth.cookie);
      if (t) headers['X-CSRF-Token'] = t;
    }
  } else throw new CanvasError('还没有登录，请先用学号密码登录。', 401);

  const opts = { url, headers, connectTimeout: 20000, readTimeout: 30000 };
  const res =
    method === 'GET'
      ? await CapacitorHttp.get(opts)
      : method === 'PUT'
      ? await CapacitorHttp.put({ ...opts, data: body })
      : method === 'POST'
      ? await CapacitorHttp.post({ ...opts, data: body })
      : await CapacitorHttp.request({ ...opts, method: 'DELETE', data: body });
  if (res.status >= 400) throw authError(res.status);
  return res;
}

async function authContext(): Promise<{ token?: string | null; cookie?: string }> {
  const token = await getToken();
  if (token) return { token };
  const session = await getSession();
  const cookie = session?.[CANVAS_ORIGIN];
  if (cookie) return { cookie };
  throw new CanvasError('还没有登录，请先用学号密码登录。', 401);
}

async function canvasGet<T>(path: string, opts: FetchOpts = {}): Promise<T> {
  const auth = await authContext();

  let url = path.startsWith('http') ? path : `${CANVAS_BASE}${path}${buildQuery(opts.params)}`;
  const first = await rawGet(url, auth);
  let data = first.data as unknown;

  if (opts.paginate) {
    const maxPages = opts.maxPages ?? 6;
    const out: unknown[] = Array.isArray(data) ? [...data] : [];
    let next = nextLink((first.headers || {}) as Record<string, string>);
    let page = 1;
    while (next && page < maxPages) {
      const r = await rawGet(next, auth);
      if (Array.isArray(r.data)) out.push(...(r.data as unknown[]));
      next = nextLink((r.headers || {}) as Record<string, string>);
      page += 1;
    }
    data = out;
  }
  return data as T;
}

/* -------------------------------- 归一化 ---------------------------------- */

type RawCourse = {
  id: number;
  name?: string;
  course_code?: string;
  teachers?: { display_name?: string }[];
  term?: { name?: string };
  credits?: number;
  enrollments?: { computed_current_score?: number | null; computed_current_grade?: string | null }[];
};

function normCourse(c: RawCourse): Course {
  return {
    id: c.id,
    name: c.name || c.course_code || `课程 ${c.id}`,
    course_code: c.course_code || String(c.id),
    color: null,
    teacher: (c.teachers && c.teachers[0] && c.teachers[0].display_name) || '',
    term: (c.term && c.term.name) || '',
    credits: c.credits ?? null,
    schedule: '',
    progress: null,
  };
}

type RawAssignment = {
  id: number;
  course_id: number;
  name: string;
  due_at: string | null;
  points_possible?: number | null;
  submission_types?: string[];
  html_url?: string;
  description?: string;
  has_submitted_submissions?: boolean;
  /** 两个来源都没取到这条作业的提交状态（见 Assignment.submission_unknown） */
  submission_unknown?: boolean;
  submission?: {
    workflow_state?: string;
    score?: number | null;
    submitted_at?: string | null;
    graded_at?: string | null;
  } | null;
};

/** 我的提交记录（按 assignment_id 索引） */
type RawSubmission = {
  assignment_id: number;
  workflow_state?: string;
  score?: number | null;
  submitted_at?: string | null;
  graded_at?: string | null;
};

/**
 * 拉取「我」在这门课下的全部提交记录。
 *
 * 参数用数字 user id 而不是 `self`：Canvas 的 `Api.map_ids` → `sis_parse_id`
 * 只认数字 / SIS id / uuid，`"self"` 会返回 [nil, nil] 被静默丢掉（等于没传，
 * 服务端再补成当前用户）。传数字 id 语义明确，也不会因为某些版本的
 * self 路由 404 而失败。
 *
 * 返回值带 `ok`：失败时调用方必须知道「没取到」，而不是把空 map 当成
 * 「一条提交都没有」。这两件事在界面上是完全不同的说法。
 */
type SubmissionsResult = { map: Record<string, RawSubmission>; ok: boolean };

async function fetchMySubmissions(courseId: number | string): Promise<SubmissionsResult> {
  const me = await getUser();
  // 没有数字 id 就别调了：这个接口要求至少给一个 student id，
  // 传 `self` 会被 sis_parse_id 解析成 nil 丢掉，服务端当成「没传」直接 400。
  if (!me?.id) return { map: {}, ok: false };

  let failed = false;
  const rows = await canvasGet<RawSubmission[]>(`/api/v1/courses/${courseId}/students/submissions`, {
    params: { per_page: 100, 'student_ids[]': me.id },
    paginate: true,
    maxPages: 6,
  }).catch((e) => {
    // 不要静默吞掉：这个接口挂了还有 include[]=submission 兜底，
    // 但留一行日志，下次「全是未提交」时能一眼看出是哪条路断了。
    failed = true;
    console.warn('[济课] 拉取提交记录失败，改用 assignments 的 include 兜底', courseId, e);
    return [] as RawSubmission[];
  });

  const map: Record<string, RawSubmission> = {};
  for (const s of rows || []) {
    if (s && s.assignment_id != null) map[String(s.assignment_id)] = s;
  }
  return { map, ok: !failed };
}

/** 提交状态的新旧程度：已交/已批改 > 未交 */
function stateRank(s?: { workflow_state?: string; submitted_at?: string | null } | null): number {
  if (!s) return -1;
  const w = s.workflow_state;
  if (w === 'graded') return 3;
  if (w === 'submitted' || w === 'pending_review') return 2;
  if (s.submitted_at) return 2;
  return w ? 1 : 0;
}

/** 从两份提交记录里挑状态更靠后的那份，分数取有值的一边 */
function pickSubmission(
  a?: { workflow_state?: string; score?: number | null; submitted_at?: string | null; graded_at?: string | null } | null,
  b?: RawSubmission | null
): RawSubmission | null {
  const best = stateRank(b) > stateRank(a) ? b : a;
  if (!best) return null;
  const score = b && b.score != null ? b.score : a?.score ?? null;
  return {
    assignment_id: 0,
    workflow_state: best.workflow_state,
    score,
    submitted_at: best.submitted_at ?? null,
    graded_at: (b && b.graded_at) || a?.graded_at || null,
  };
}

/**
 * 合并两个来源的提交状态。
 *
 * `include[]=submission`（Canvas 文档明确写的是「当前用户自己的提交」）和
 * `/students/submissions` 各自都可能拿到、也都可能漏掉某条作业，
 * 所以取「更靠后」的那个状态，而不是谁覆盖谁。
 *
 * `includeOk` 告诉我们 assignments 这一路本身有没有成功：
 * - 成功：include 里没有 submission，就是**真的没交**，可以放心说「未提交」；
 * - 失败：我们根本不知道交没交，标 submission_unknown，界面显示「状态未知」。
 *   这一条是修「明明交了却显示未交」的关键——之前失败会被 .catch 成空数组，
 *   然后悄悄当成「没交」，等于拿假消息糊弄用户。
 */
function mergeSubmissions(
  list: RawAssignment[],
  mine: SubmissionsResult,
  includeOk: boolean
): RawAssignment[] {
  return list.map((a) => {
    const s = pickSubmission(a.submission, mine.map[String(a.id)]);
    // 两个来源都成功、都查无此提交 → 确定未交
    const unknown = !s && !includeOk && !mine.ok;
    return {
      ...a,
      has_submitted_submissions: undefined,
      submission_unknown: unknown,
      submission: s
        ? {
            workflow_state: s.workflow_state,
            score: s.score ?? null,
            submitted_at: s.submitted_at ?? null,
            graded_at: s.graded_at ?? null,
          }
        : null,
    };
  });
}

function normAssignment(a: RawAssignment): Assignment {
  return {
    id: a.id,
    course_id: a.course_id,
    name: a.name,
    due_at: a.due_at,
    points_possible: a.points_possible ?? null,
    submission_types: a.submission_types || [],
    html_url: a.html_url || '',
    description: a.description || '',
    has_submitted_submissions: false,
    submission_unknown: a.submission_unknown,
    submission: a.submission
      ? {
          workflow_state: a.submission.workflow_state,
          score: a.submission.score ?? null,
          submitted_at: a.submission.submitted_at ?? null,
          graded_at: a.submission.graded_at ?? null,
        }
      : null,
  };
}

const stripHtml = (s: string): string => (s || '').replace(/<[^>]+>/g, '').trim();

/* --------------------------------- 认证 ---------------------------------- */

export async function loginWithToken(token: string): Promise<{ ok: boolean; user: { name: string } }> {
  const trimmed = token.trim();
  if (!trimmed) throw new CanvasError('令牌不能为空。');
  const res = await CapacitorHttp.get({
    url: `${CANVAS_BASE}/api/v1/users/self`,
    headers: { Authorization: `Bearer ${trimmed}`, Accept: 'application/json' },
    connectTimeout: 20000,
    readTimeout: 20000,
  });
  if (res.status >= 400) throw authError(res.status);
  const data = res.data as CanvasUser;
  await setToken(trimmed);
  await setUser(data);
  return { ok: true, user: { name: data.name || '同学' } };
}

export async function logout(): Promise<{ ok: boolean }> {
  await setToken(null);
  await setSession(null);
  try {
    await tjAuth.clearCredentials();
    await tjAuth.clearJwToken();
    await tjAuth.logout();
  } catch {
    /* 桌面端没有这个插件 */
  }
  await clearJwSession();
  return { ok: true };
}

export async function authStatus(): Promise<{ running: boolean; status: string; message: string }> {
  const cookies = await getSession();
  return {
    running: false,
    status: cookies && cookies[CANVAS_ORIGIN] ? 'ok' : 'app',
    message: cookies && cookies[CANVAS_ORIGIN] ? '已登录（统一身份认证）' : '尚未登录',
  };
}

export async function loginBrowser(): Promise<{ running: boolean; status: string; message: string }> {
  throw new CanvasError('App 内请用学号密码登录。');
}

/**
 * 学号 + 密码登录。
 *
 * 流程：原生插件开隐藏 WebView 走 IAM → 拿到 Canvas / 录课 / 教务处的 Cookie →
 * 存进 Preferences → 用 Cookie 调 /users/self 确认身份。
 * 密码本身由插件用 AndroidKeyStore 加密后单独保存，JS 侧只留用户名。
 */
export async function loginWithPassword(
  username: string,
  password: string,
  remember = true
): Promise<{ ok: boolean; user: { name: string } }> {
  const u = username.trim();
  if (!u || !password) throw new CanvasError('请填写学号和密码。');

  let res: { ok: boolean; cookies: CookieMap };
  try {
    res = await tjAuth.login({ username: u, password });
  } catch (e) {
    const msg = (e as Error).message || '';
    if (msg.includes('NEED_CAPTCHA')) {
      throw new CanvasError('这次登录需要输入验证码，请稍后再试一次。');
    }
    throw new CanvasError(msg || '登录失败，请检查学号和密码。');
  }

  await setSession(res.cookies);
  const self = await canvasGet<CanvasUser>('/api/v1/users/self');
  await setUser(self);
  if (remember) {
    try {
      await tjAuth.saveCredentials({ username: u, password });
      await setSavedUsername(u);
    } catch {
      /* 保存失败不影响登录 */
    }
    // 顺手把教务处（1.tongji）的会话也建起来，省得同学再点一次。
    // 失败无所谓，课表页会自己提示重新授权。
    void tjAuth.jwLogin().catch(() => undefined);
  }
  return { ok: true, user: { name: self.name || '同学' } };
}

/** 用本地保存的凭据静默重登（会话过期时用） */
export async function reloginWithSaved(): Promise<boolean> {
  try {
    const c = await tjAuth.loadCredentials();
    if (!c.username || !c.password) return false;
    await loginWithPassword(c.username, c.password, false);
    return true;
  } catch {
    return false;
  }
}

export async function savedCredentials(): Promise<{ username: string; password: string }> {
  try {
    return await tjAuth.loadCredentials();
  } catch {
    return { username: '', password: '' };
  }
}

export async function clearCredentials(): Promise<{ cleared: boolean }> {
  try {
    await tjAuth.clearCredentials();
  } catch {
    /* 桌面端没有插件 */
  }
  await setSavedUsername(null);
  return { cleared: true };
}

export async function getSavedUsername(): Promise<string> {
  const { value } = await Preferences.get({ key: K_SAVED_USER });
  return value || '';
}

async function setSavedUsername(name: string | null): Promise<void> {
  if (name) await Preferences.set({ key: K_SAVED_USER, value: name });
  else await Preferences.remove({ key: K_SAVED_USER });
}

/* -------------------------------- 数据聚合 -------------------------------- */

export function computeStats(dash: Omit<Dashboard, 'stats' | 'generated_at'>): Dashboard['stats'] {
  const DAY = 86400_000;
  const t = Date.now();
  // 已提交/已批改的作业不该再算进「逾期」「负载」，否则首页数字会虚高。
  // 状态未知的也不能算：没取到就是不知道，不能说人家逾期。
  const withDue = dash.assignments.filter((a) => a.due_at && needsAction(a));
  const ms = (a: Assignment) => new Date(a.due_at as string).getTime();

  const upcoming = withDue.filter((a) => ms(a) > t - DAY).sort((a, b) => ms(a) - ms(b));
  const overdue = withDue.filter((a) => ms(a) < t);
  const next7 = upcoming.filter((a) => ms(a) < t + 7 * DAY);

  const load: { date: string; count: number }[] = [];
  for (let i = 0; i < 14; i += 1) {
    const dayStart = new Date();
    dayStart.setHours(0, 0, 0, 0);
    const s = dayStart.getTime() + i * DAY;
    const e = s + DAY;
    load.push({
      date: new Date(s).toISOString(),
      count: withDue.filter((a) => ms(a) >= s && ms(a) < e).length,
    });
  }

  return {
    totalAssignments: dash.assignments.length,
    upcomingCount: upcoming.length,
    overdueCount: overdue.length,
    next7Count: next7.length,
    load,
  };
}

export function demoDashboard(): Dashboard {
  const d = buildDemo();
  return { ...d, stats: computeStats(d) };
}

/** computeStats 接受不带 stats 的对象 */
type NoStats = Omit<Dashboard, 'stats'>;

/**
 * 拉一门课的作业列表，并把「这一路成没成功」一起带出来。
 *
 * 之前是 `.catch(() => [])`，失败和「这门课真没作业」长得一模一样，
 * 下游只能当成「没有作业」→ 界面上凭空多出一堆「未提交」。
 * 现在失败会显式带上 ok:false，让 mergeSubmissions 能标「状态未知」。
 */
async function fetchAssignments(
  courseId: number | string
): Promise<{ list: RawAssignment[]; ok: boolean }> {
  try {
    const list = await canvasGet<RawAssignment[]>(`/api/v1/courses/${courseId}/assignments`, {
      // include[]=submission 是 Canvas 文档里「当前用户自己的提交」，
      // 和 /students/submissions 互为兜底：任一拿到就够。
      params: { per_page: 100, 'include[]': 'submission' },
      paginate: true,
      maxPages: 4,
    });
    return { list: list || [], ok: true };
  } catch (e) {
    console.warn('[济课] 拉取作业列表失败', courseId, e);
    return { list: [], ok: false };
  }
}

async function buildLive(): Promise<Omit<Dashboard, 'stats' | 'generated_at'>> {
  const self = await canvasGet<CanvasUser>('/api/v1/users/self');
  const rawCourses = await canvasGet<RawCourse[]>('/api/v1/courses', {
    params: { per_page: 100, enrollment_state: 'active' },
    paginate: true,
    maxPages: 4,
  });
  const courses = (rawCourses || []).map(normCourse);
  const ids = courses.map((c) => c.id);

  const [assignLists, anns, enrollments] = await Promise.all([
    Promise.all(
      ids.map(async (id) => {
        const [res, mine] = await Promise.all([fetchAssignments(id), fetchMySubmissions(id)]);
        return mergeSubmissions(res.list, mine, res.ok);
      })
    ),
    ids.length
      ? canvasGet<Announcement[]>(`/api/v1/announcements`, {
          params: { 'context_codes[]': ids.map((id) => `course_${id}`), per_page: 20 },
          paginate: true,
          maxPages: 2,
        }).catch(() => [] as Announcement[])
      : Promise.resolve([] as Announcement[]),
    Promise.all(
      ids.map((id) =>
        canvasGet<RawCourse>(`/api/v1/courses/${id}`, {
          params: { 'include[]': 'enrollments' },
        }).catch(() => null)
      )
    ),
  ]);

  const assignments = assignLists.flat().map(normAssignment);

  const grades: Record<string, Grade> = {};
  enrollments.forEach((c, i) => {
    const en = c && c.enrollments && c.enrollments[0];
    if (en && en.computed_current_score != null) {
      grades[String(ids[i])] = {
        current: en.computed_current_score,
        possible: 100,
        letter: en.computed_current_grade || '',
        weight: 1,
      };
    }
  });

  const announcements: Announcement[] = (anns || []).map((a) => {
    const raw = a as unknown as {
      id: number;
      course_id?: number;
      context_code?: string;
      title: string;
      message?: string;
      posted_at: string;
      author?: { display_name?: string };
    };
    return {
      id: raw.id,
      course_id: raw.course_id || (raw.context_code || '').replace('course_', ''),
      title: raw.title,
      message: stripHtml(raw.message || '').slice(0, 400),
      posted_at: raw.posted_at,
      author: (raw.author && raw.author.display_name) || '',
    };
  });

  return {
    demo: false,
    user: {
      name: (self && self.name) || '同学',
      short_name: (self && self.short_name) || '',
      avatar: (self && self.avatar_url) || null,
      school: '同济大学',
    },
    courses,
    assignments,
    announcements,
    grades,
    files: [],
    replay: [],
  };
}

export async function loadDashboard(): Promise<Dashboard> {
  const logged = await isLoggedIn();
  if (!logged) return demoDashboard();
  try {
    const live = await buildLive();
    const dash: Dashboard = {
      ...live,
      generated_at: Date.now(),
      stats: computeStats(live),
    };
    await Preferences.set({ key: K_CACHE, value: JSON.stringify(dash) });
    return dash;
  } catch (err) {
    const e = err as CanvasError;
    if (e.status === 401 || e.status === 403) {
      const d = demoDashboard();
      return { ...d, authError: e.message || '登录已失效' };
    }
    // 网络错误：有缓存先用缓存，让界面不至于空着
    const { value } = await Preferences.get({ key: K_CACHE });
    if (value) {
      try {
        const cached = JSON.parse(value) as Dashboard;
        return { ...cached, authError: '网络不可用，显示上次同步的数据' };
      } catch {
        /* ignore */
      }
    }
    throw err;
  }
}

export async function loadCourse(id: string | number): Promise<{
  course: Course;
  assignments: Assignment[];
  announcements: Announcement[];
  files: { id: number; display_name: string; size: number; updated_at: string }[];
  modules: unknown[];
  discussions: unknown[];
}> {
  const logged = await isLoggedIn();
  const numericId = String(id).replace(/^course_/, '');

  if (!logged) {
    const d = demoDashboard();
    return {
      course: d.courses.find((c) => String(c.id) === numericId) || d.courses[0],
      assignments: d.assignments.filter((a) => String(a.course_id) === numericId),
      announcements: d.announcements.filter((a) => String(a.course_id) === numericId),
      files: [],
      modules: [],
      discussions: [],
    };
  }

  const [courseRaw, assignRes, anns, files] = await Promise.all([
    canvasGet<RawCourse>(`/api/v1/courses/${numericId}`).catch(() => null),
    fetchAssignments(numericId),
    canvasGet<Announcement[]>('/api/v1/announcements', {
      params: { 'context_codes[]': [`course_${numericId}`], per_page: 10 },
    }).catch(() => [] as Announcement[]),
    canvasGet<{ id: number; display_name: string; size: number; updated_at: string }[]>(
      `/api/v1/courses/${numericId}/files`,
      { params: { per_page: 50 }, paginate: true, maxPages: 2 }
    ).catch(() => []),
  ]);

  const course = courseRaw ? normCourse(courseRaw) : { id: numericId, name: `课程 ${numericId}`, course_code: numericId };
  const mine = await fetchMySubmissions(numericId);

  return {
    course,
    assignments: mergeSubmissions(assignRes.list, mine, assignRes.ok).map(normAssignment),
    announcements: (anns || []).map((a) => {
      const raw = a as unknown as {
        id: number;
        course_id?: number;
        context_code?: string;
        title: string;
        message?: string;
        posted_at: string;
        author?: { display_name?: string };
      };
      return {
        id: raw.id,
        course_id: raw.course_id || numericId,
        title: raw.title,
        message: stripHtml(raw.message || '').slice(0, 400),
        posted_at: raw.posted_at,
        author: (raw.author && raw.author.display_name) || '',
      };
    }),
    files: files || [],
    modules: [],
    discussions: [],
  };
}

/* ------------------------------- 点名签到 --------------------------------- */

/**
 * 同济的「点名签到」不是 Canvas 原生功能，是挂在课程导航里的 LTI 外部工具
 * （context_external_tool_54 → /lti-launch/rollcall → /lms/rollcall/）。
 *
 * 拿数据的链路（实测约 200ms）：
 *   1. GET  /courses/<id>/external_tools/54   拿到一张 38 个 hidden input 的
 *      LTI 表单（含 oauth_* 签名参数）
 *   2. POST 表单到 /lti-launch/rollcall       返回一个注入 window.accessToken
 *      的 HTML 外壳，这个 JWT 的 aud 里带学号 + 课程 id + 选课类型
 *   3. GET  /lms-lti-rollcall-tongji/sign/records/?courseCode=<id>
 *      带 Authorization: <JWT>，返回签到记录
 *
 * 注意：sessionless_launch 拿到的 verifier 链接也能打开，但返回的 HTML 里
 * 没有 accessToken（前端要靠它再换一次），所以还是走上面这条直路。
 */
const ROLLCALL_BASE = `${CANVAS_BASE}/lms-lti-rollcall-tongji`;
const ROLLCALL_TOOL_ID = 54;

/** 签到状态 → 展示文案与色调，顺序同签到子系统里的 SignStatusCons */
export const SIGN_STATE_LABEL: Record<string, string> = {
  NORMAL: '已签到',
  AMEND: '补签',
  LATE: '迟到',
  LEAVE_EARLY: '早退',
  TRUANT: '旷课',
  UNNORMAL: '未签到',
  SICK_LEAVE: '病假',
  PERSONAL_LEAVE: '事假',
  LEAVE: '请假',
  ETC: '其他',
};

export type SignRecord = {
  id: string;
  /** 第几次点名，按学期累计 */
  rollcallNum: number;
  state: string;
  createdDate: string;
};

async function rollcallToken(courseId: string): Promise<string | null> {
  const session = await getSession();
  const cookie = session?.[CANVAS_ORIGIN];
  const token = await getToken();
  // LTI 表单只认浏览器会话 Cookie；纯令牌登录拿不到这张表单
  if (!cookie && !token) return null;

  const headers: Record<string, string> = { Accept: 'text/html' };
  if (cookie) headers.Cookie = cookie;
  else if (token) headers.Authorization = `Bearer ${token}`;

  const page = await CapacitorHttp.get({
    url: `${CANVAS_BASE}/courses/${courseId}/external_tools/${ROLLCALL_TOOL_ID}`,
    headers,
    connectTimeout: 20000,
    readTimeout: 30000,
  });
  const html = typeof page.data === 'string' ? page.data : '';
  if (!html) return null;

  const start = html.indexOf('<form');
  const end = html.indexOf('</form>', start);
  if (start < 0 || end < 0) return null;
  const form = html.slice(start, end + 7);
  const action = /action="([^"]+)"/.exec(form)?.[1];
  if (!action) return null;

  const pairs: string[] = [];
  for (const m of form.matchAll(/<input[^>]*>/g)) {
    const name = /name="([^"]*)"/.exec(m[0])?.[1];
    const value = /value="([^"]*)"/.exec(m[0])?.[1] ?? '';
    if (name) pairs.push(`${encodeURIComponent(name)}=${encodeURIComponent(value)}`);
  }

  const launched = await CapacitorHttp.post({
    url: action.replace(/&amp;/g, '&'),
    headers: { ...headers, 'Content-Type': 'application/x-www-form-urlencoded' },
    data: pairs.join('&'),
    connectTimeout: 20000,
    readTimeout: 30000,
  });
  const shell = typeof launched.data === 'string' ? launched.data : '';
  return /accessToken\s*=\s*"([^"]+)"/.exec(shell)?.[1] ?? null;
}

/** 拉某门课的点名签到记录（按签到号倒序）。拿不到就返回空数组，不阻塞页面。 */
export async function loadAttendance(courseId: string | number): Promise<SignRecord[]> {
  const id = String(courseId).replace(/^course_/, '');
  if (!(await isLoggedIn())) return [];

  try {
    const token = await rollcallToken(id);
    if (!token) return [];
    const res = await CapacitorHttp.get({
      url: `${ROLLCALL_BASE}/sign/records/?courseCode=${id}&pageSize=200&pageNum=1&total=0`,
      headers: { Authorization: token, Accept: 'application/json' },
      connectTimeout: 20000,
      readTimeout: 30000,
    });
    const body =
      typeof res.data === 'string'
        ? (JSON.parse(res.data) as { body?: { dataList?: SignRecord[] } })
        : (res.data as { body?: { dataList?: SignRecord[] } });
    const list = body?.body?.dataList;
    if (!Array.isArray(list)) return [];
    return list
      .filter((r) => r && r.state)
      .map((r) => ({
        id: String(r.id || ''),
        rollcallNum: Number(r.rollcallNum) || 0,
        state: String(r.state),
        createdDate: String(r.createdDate || ''),
      }))
      .sort((a, b) => b.rollcallNum - a.rollcallNum);
  } catch {
    return [];
  }
}
