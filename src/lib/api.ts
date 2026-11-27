import { isNative } from './platform';
import {
  DEFAULT_SETTINGS,
  demoDashboard,
  getSettings,
  getToken,
  getUser,
  loadCourse,
  loadDashboard,
  loginWithToken,
  logout as nativeLogout,
  saveSettings as nativeSaveSettings,
  type Settings,
} from './nativeApi';

export type Course = {
  id: number | string;
  name: string;
  course_code: string;
  color?: string | null;
  teacher?: string;
  term?: string;
  credits?: number | null;
  schedule?: string;
  progress?: number | null;
};

export type Assignment = {
  id: number;
  course_id: number | string;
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

export type Announcement = {
  id: number;
  course_id: number | string;
  title: string;
  message: string;
  posted_at: string;
  author?: string;
};

export type Grade = {
  current: number;
  possible: number;
  letter: string;
  weight: number;
};

export type ReplayLesson = {
  id: string;
  course: string;
  title: string;
  date: string;
  minutes: number;
  watched: number;
};

export type Dashboard = {
  demo: boolean;
  authError?: string;
  generated_at: number;
  user: { name: string; short_name?: string; avatar?: string | null; school?: string };
  courses: Course[];
  assignments: Assignment[];
  announcements: Announcement[];
  grades: Record<string, Grade>;
  files: { id: number; display_name: string; size: number; updated_at: string }[];
  replay: ReplayLesson[];
  stats: {
    totalAssignments: number;
    upcomingCount: number;
    overdueCount: number;
    next7Count: number;
    load: { date: string; count: number }[];
  };
};

export type AppConfig = {
  mode: 'none' | 'token' | 'cookie' | 'demo';
  user: { id?: number; name: string; short_name?: string } | null;
  hasToken: boolean;
  dataDir: string;
  settings: {
    theme: 'auto' | 'light' | 'dark';
    ddlHorizonDays: number;
    hideCompleted: boolean;
    gpaScale: string;
    notifications: boolean;
    replayUrl: string;
  };
};

async function req<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error((body as { error?: string }).error || `请求失败 ${res.status}`);
  }
  return res.json() as Promise<T>;
}

/** App 内的配置对象（令牌存在本机 Preferences 里，没有服务端） */
async function nativeConfig(): Promise<AppConfig> {
  const token = await getToken();
  const user = await getUser();
  const settings: Settings = await getSettings();
  return {
    mode: token ? 'token' : 'none',
    user: user ? { id: user.id, name: user.name, short_name: user.short_name } : null,
    hasToken: Boolean(token),
    dataDir: '本机存储',
    settings,
  };
}

export const api = {
  config: (): Promise<AppConfig> => (isNative() ? nativeConfig() : req<AppConfig>('/api/config')),

  dashboard: (): Promise<Dashboard> => (isNative() ? loadDashboard() : req<Dashboard>('/api/dashboard')),

  course: (id: string | number) =>
    isNative()
      ? loadCourse(id)
      : req<{
          course: Course;
          assignments: Assignment[];
          announcements: Announcement[];
          files: { id: number; display_name: string; size: number; updated_at: string }[];
          modules: unknown[];
          discussions: unknown[];
        }>(`/api/course/${id}`),

  loginToken: (token: string): Promise<{ ok: boolean; user: { name: string } }> =>
    isNative()
      ? loginWithToken(token)
      : req<{ ok: boolean; user: { name: string } }>('/api/auth/token', {
          method: 'POST',
          body: JSON.stringify({ token }),
        }),

  loginBrowser: (): Promise<{ running: boolean; status: string; message: string }> =>
    isNative()
      ? Promise.resolve({
          running: false,
          status: 'app',
          message: 'App 内请使用访问令牌登录。',
        })
      : req<{ running: boolean; status: string; message: string }>('/api/auth/browser', {
          method: 'POST',
        }),

  authStatus: (): Promise<{ running: boolean; status: string; message: string }> =>
    isNative()
      ? Promise.resolve({ running: false, status: 'app', message: '' })
      : req<{ running: boolean; status: string; message: string }>('/api/auth/status'),

  logout: (): Promise<{ ok: boolean }> =>
    isNative() ? nativeLogout() : req<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),

  refresh: (): Promise<{ ok: boolean }> =>
    isNative() ? Promise.resolve({ ok: true }) : req<{ ok: boolean }>('/api/refresh', { method: 'POST' }),

  saveSettings: (
    patch: Partial<AppConfig['settings']>
  ): Promise<{ ok: boolean; settings: AppConfig['settings'] }> =>
    isNative()
      ? nativeSaveSettings(patch).then((s) => ({ ok: true, settings: s }))
      : req<{ ok: boolean; settings: AppConfig['settings'] }>('/api/settings', {
          method: 'POST',
          body: JSON.stringify(patch),
        }),

  replay: (): Promise<{ url: string; note: string }> =>
    isNative()
      ? getSettings().then((s) => ({
          url: s.replayUrl || DEFAULT_SETTINGS.replayUrl,
          note: '同济 Look 录播平台，需要在窗口内用统一身份认证登录。',
        }))
      : req<{ url: string; note: string }>('/api/replay'),
};

export { demoDashboard };
