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

export const CANVAS_BASE = 'https://canvas.tongji.edu.cn';
export const DEFAULT_REPLAY_URL =
  'https://look.tongji.edu.cn/education/?tenant_code=222#/home?menu_code=C-wdkc,-1';

const K_TOKEN = 'tj.token';
const K_SETTINGS = 'tj.settings';
const K_USER = 'tj.user';
const K_CACHE = 'tj.dash';

export type Settings = AppConfig['settings'];

export const DEFAULT_SETTINGS: Settings = {
  theme: 'auto',
  ddlHorizonDays: 21,
  hideCompleted: true,
  gpaScale: '4.0',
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

async function rawGet(url: string, token: string) {
  const res = await CapacitorHttp.get({
    url,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    },
    connectTimeout: 20000,
    readTimeout: 30000,
  });
  if (res.status >= 400) throw authError(res.status);
  return res;
}

async function canvasGet<T>(path: string, opts: FetchOpts = {}): Promise<T> {
  const token = await getToken();
  if (!token) throw new CanvasError('还没有登录，请先填写 Canvas 访问令牌。', 401);

  let url = path.startsWith('http') ? path : `${CANVAS_BASE}${path}${buildQuery(opts.params)}`;
  const first = await rawGet(url, token);
  let data = first.data as unknown;

  if (opts.paginate) {
    const maxPages = opts.maxPages ?? 6;
    const out: unknown[] = Array.isArray(data) ? [...data] : [];
    let next = nextLink((first.headers || {}) as Record<string, string>);
    let page = 1;
    while (next && page < maxPages) {
      const r = await rawGet(next, token);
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
  submission?: {
    workflow_state?: string;
    score?: number | null;
    submitted_at?: string | null;
    graded_at?: string | null;
  } | null;
};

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
    has_submitted_submissions: Boolean(a.has_submitted_submissions),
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
  return { ok: true };
}

export async function authStatus(): Promise<{ running: boolean; status: string; message: string }> {
  return {
    running: false,
    status: 'app',
    message: 'App 内使用访问令牌登录，无需启动浏览器。',
  };
}

export async function loginBrowser(): Promise<{ running: boolean; status: string; message: string }> {
  throw new CanvasError('App 内请在「设置 → 访问令牌」里填写令牌，或在浏览器中打开 Canvas 生成。');
}

/* -------------------------------- 数据聚合 -------------------------------- */

export function computeStats(dash: Omit<Dashboard, 'stats' | 'generated_at'>): Dashboard['stats'] {
  const DAY = 86400_000;
  const t = Date.now();
  const withDue = dash.assignments.filter((a) => a.due_at);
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
      ids.map((id) =>
        canvasGet<RawAssignment[]>(`/api/v1/courses/${id}/assignments`, {
          params: { per_page: 100, 'include[]': 'submission' },
          paginate: true,
          maxPages: 4,
        }).catch(() => [] as RawAssignment[])
      )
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
  const token = await getToken();
  if (!token) return demoDashboard();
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
  const token = await getToken();
  const numericId = String(id).replace(/^course_/, '');

  if (!token) {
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

  const [courseRaw, assignments, anns, files] = await Promise.all([
    canvasGet<RawCourse>(`/api/v1/courses/${numericId}`).catch(() => null),
    canvasGet<RawAssignment[]>(`/api/v1/courses/${numericId}/assignments`, {
      params: { per_page: 100, 'include[]': 'submission' },
      paginate: true,
      maxPages: 4,
    }).catch(() => [] as RawAssignment[]),
    canvasGet<Announcement[]>('/api/v1/announcements', {
      params: { 'context_codes[]': [`course_${numericId}`], per_page: 10 },
    }).catch(() => [] as Announcement[]),
    canvasGet<{ id: number; display_name: string; size: number; updated_at: string }[]>(
      `/api/v1/courses/${numericId}/files`,
      { params: { per_page: 50 }, paginate: true, maxPages: 2 }
    ).catch(() => []),
  ]);

  const course = courseRaw ? normCourse(courseRaw) : { id: numericId, name: `课程 ${numericId}`, course_code: numericId };

  return {
    course,
    assignments: (assignments || []).map(normAssignment),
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
