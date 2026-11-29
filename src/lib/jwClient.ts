/**
 * 教务处（1.tongji.edu.cn）数据层 —— 桌面端。
 *
 * App 里由 `jwApi.ts` 用 CapacitorHttp 直连；桌面端浏览器受 CORS 限制，
 * 只能走本地 Express 的 `/api/jw/*` 代理。两边返回的数据结构保持一致，
 * 上层视图（课表 / 绩点计算器）不用区分平台。
 */
import { isNative } from './platform';
import { tjAuth } from './tjAuth';
import {
  clearJwSession,
  getClassNodes,
  getCurrentCalendar,
  getFullTimetable,
  getMyGrades,
  getNotices,
  getNoticeDetail,
  getSessionUser,
  type CalendarInfo,
  type ClassNode,
  type ClassSlot,
  type JwGrades,
  type JwNotice,
  type JwUser,
} from './jwApi';

export type { CalendarInfo, ClassNode, ClassSlot, JwGrades, JwNotice, JwUser };
export { JwError } from './jwApi';

async function req<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { headers: { 'Content-Type': 'application/json' }, ...init });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((body as { error?: string }).error || `请求失败 ${res.status}`);
  return body as T;
}

export type JwStatus = {
  token: boolean;
  savedAt?: number;
  login?: { running: boolean; status: string; message: string };
};

export async function jwStatus(): Promise<JwStatus> {
  if (isNative()) {
    try {
      const r = await tjAuth.jwToken();
      return { token: Boolean(r.token) };
    } catch {
      return { token: false };
    }
  }
  return req<JwStatus>('/api/jw/status');
}

/** 桌面端点「登录教务处」：弹一个有头浏览器走 SSO，抓 sessionid */
export async function loginJw(): Promise<{ running: boolean; status: string; message: string }> {
  if (isNative()) {
    await tjAuth.jwLogin();
    return { running: false, status: 'ok', message: '教务处会话已建立' };
  }

  // 桌面端：后端会拉起一个有头浏览器，这里轮询等它抓到 sessionid
  await req('/api/jw/login', { method: 'POST' });
  const deadline = Date.now() + 5 * 60_000;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 1500));
    const st = await req<JwStatus>('/api/jw/status');
    if (st.token) return { running: false, status: 'ok', message: '教务处会话已建立' };
    const l = st.login;
    if (l && (l.status === 'timeout' || l.status === 'error')) {
      throw new Error(l.message || '教务处登录失败');
    }
  }
  throw new Error('教务处登录超时，请重试');
}

export async function logoutJw(): Promise<void> {
  if (isNative()) {
    await clearJwSession();
    return;
  }
  await req('/api/jw/logout', { method: 'POST' });
}

export async function loadCalendar(): Promise<CalendarInfo> {
  if (isNative()) return getCurrentCalendar();
  return req<CalendarInfo>('/api/jw/calendar');
}

export async function loadNodes(calendarId: number): Promise<ClassNode[]> {
  if (isNative()) return getClassNodes(calendarId);
  return req<ClassNode[]>(`/api/jw/nodes/${calendarId}`);
}

export async function loadTimetable(
  calendarId: number,
  weekNum: number,
  onProgress?: (done: number, total: number) => void
): Promise<{ slots: ClassSlot[]; weeks: Map<string, number[]> }> {
  if (isNative()) return getFullTimetable(calendarId, weekNum, onProgress);
  onProgress?.(1, 1);
  const r = await req<{ slots: ClassSlot[]; weeks: Record<string, number[]> }>(
    `/api/jw/timetable?calendarId=${calendarId}`
  );
  return { slots: r.slots || [], weeks: new Map(Object.entries(r.weeks || {})) };
}

export async function loadSessionUser(): Promise<JwUser | null> {
  if (isNative()) return getSessionUser();
  try {
    return await req<JwUser | null>('/api/jw/me');
  } catch {
    return null;
  }
}

export async function loadGrades(): Promise<JwGrades> {
  if (isNative()) {
    const me = await getSessionUser();
    if (!me?.uid) throw new Error('没有拿到教务处的学号，请先登录');
    return getMyGrades(me.uid);
  }
  return req<JwGrades>('/api/jw/grades');
}

export async function loadNotices(page = 1, size = 20): Promise<{ total: number; list: JwNotice[] }> {
  if (isNative()) return getNotices(page, size);
  return req<{ total: number; list: JwNotice[] }>(`/api/jw/notices?page=${page}&size=${size}`);
}

export async function loadNoticeDetail(id: number): Promise<JwNotice> {
  if (isNative()) return getNoticeDetail(id);
  return req<JwNotice>(`/api/jw/notice/${id}`);
}
