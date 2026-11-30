import { getConfig, cacheGet, cacheSet, cacheClear } from './store.js';

export const CANVAS_BASE = 'https://canvas.tongji.edu.cn';

export class CanvasError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

function cookieHeader(cookies) {
  if (!cookies) return '';
  if (Array.isArray(cookies.cookies)) {
    return cookies.cookies
      .filter((c) => c.domain.includes('tongji.edu.cn') || c.domain.includes('canvas'))
      .map((c) => `${c.name}=${c.value}`)
      .join('; ');
  }
  return '';
}

export function authHeaders() {
  const cfg = getConfig();
  if (cfg.mode === 'token' && cfg.token) {
    return { Authorization: `Bearer ${cfg.token}` };
  }
  if (cfg.mode === 'cookie' && cfg.cookies) {
    const headers = { Cookie: cookieHeader(cfg.cookies) };
    const raw = cookieHeader(cfg.cookies)
      .split('; ')
      .find((p) => p.startsWith('_csrf_token='));
    if (raw) {
      headers['X-CSRF-Token'] = decodeURIComponent(raw.slice('_csrf_token='.length));
    }
    headers['X-Requested-With'] = 'XMLHttpRequest';
    return headers;
  }
  return {};
}

/** Low-level Canvas GET with pagination support. */
export async function canvasFetch(pathname, { params, paginate = true, maxPages = 6 } = {}) {
  const cfg = getConfig();
  if (cfg.mode === 'none') throw new CanvasError('未登录', 401);

  const url = new URL(pathname, CANVAS_BASE);
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      if (v === undefined || v === null) continue;
      if (Array.isArray(v)) v.forEach((item) => url.searchParams.append(k, item));
      else url.searchParams.set(k, String(v));
    }
  }

  const out = [];
  let next = url.toString();
  let page = 0;

  while (next && page < maxPages) {
    const res = await fetch(next, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'TJCanvas/0.1 (+local desktop client)',
        ...authHeaders(),
      },
      redirect: 'manual',
    });

    if (res.status === 401 || res.status === 403) {
      throw new CanvasError('登录已失效，请重新登录', res.status);
    }
    if (res.status === 302 || res.status === 301) {
      throw new CanvasError('登录已失效（被重定向到登录页）', 401);
    }
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new CanvasError(`Canvas 接口错误 ${res.status}: ${text.slice(0, 200)}`, res.status);
    }

    const data = await res.json().catch(() => null);
    if (Array.isArray(data)) out.push(...data);
    else return data;

    const link = res.headers.get('link') || '';
    const m = link.match(/<([^>]+)>;\s*rel="next"/);
    next = m && paginate ? m[1] : null;
    page += 1;
  }

  return out;
}

export async function cached(key, ttl, fn) {
  const hit = cacheGet(key, ttl);
  if (hit !== undefined) return hit;
  const v = await fn();
  cacheSet(key, v);
  return v;
}

export { cacheClear };

/* --------------------------------- auth ---------------------------------- */

export async function verifyToken(token) {
  const res = await fetch(`${CANVAS_BASE}/api/v1/users/self`, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
  });
  if (!res.ok) {
    if (res.status === 401 || res.status === 403) {
      throw new CanvasError('令牌无效或已过期，请重新生成后再试。', res.status);
    }
    throw new CanvasError(`Canvas 返回 ${res.status}，请稍后重试。`, res.status);
  }
  return res.json();
}

/* ------------------------------ raw helpers ------------------------------ */

export const api = {
  self: () => cached('self', 300_000, () => canvasFetch('/api/v1/users/self')),

  courses: () =>
    cached('courses', 120_000, () =>
      canvasFetch('/api/v1/courses', {
        params: {
          enrollment_state: 'active',
          'include[]': ['term', 'teachers', 'total_students', 'course_image'],
          per_page: 100,
        },
      })
    ),

  course: (id) =>
    cached(`course:${id}`, 120_000, () =>
      canvasFetch(`/api/v1/courses/${id}`, {
        params: { 'include[]': ['term', 'teachers', 'syllabus_body', 'total_students'] },
      })
    ),

  upcomingEvents: () =>
    cached('upcoming', 90_000, () =>
      canvasFetch('/api/v1/users/self/upcoming_events', { params: { per_page: 100 } })
    ),

  todo: () => cached('todo', 60_000, () => canvasFetch('/api/v1/users/self/todo')),

  missing: () =>
    cached('missing', 120_000, () =>
      canvasFetch('/api/v1/users/self/missing_submissions', {
        params: { per_page: 50, 'include[]': ['course'] },
      })
    ),

  assignments: (courseId, bucket) =>
    cached(`assign:${courseId}:${bucket || 'all'}`, 90_000, () =>
      canvasFetch(`/api/v1/courses/${courseId}/assignments`, {
        params: {
          per_page: 100,
          order_by: 'due_at',
          'include[]': ['submission', 'score_statistics'],
          bucket: bucket || undefined,
        },
      })
    ),

  enrollments: (courseId) =>
    cached(`enroll:${courseId}`, 120_000, () =>
      canvasFetch(`/api/v1/courses/${courseId}/enrollments`, {
        params: { user_id: 'self', per_page: 10 },
      })
    ),

  announcements: (courseIds) =>
    cached(`ann:${(courseIds || []).join(',')}`, 120_000, () =>
      canvasFetch('/api/v1/announcements', {
        params: {
          'context_codes[]': (courseIds || []).map((id) => `course_${id}`),
          per_page: 40,
          active_only: true,
          'include[]': ['sections'],
        },
      })
    ),

  files: (courseId) =>
    cached(`files:${courseId}`, 180_000, () =>
      canvasFetch(`/api/v1/courses/${courseId}/files`, {
        params: { per_page: 100, sort: 'updated_at', order: 'desc' },
      })
    ),

  modules: (courseId) =>
    cached(`modules:${courseId}`, 180_000, () =>
      canvasFetch(`/api/v1/courses/${courseId}/modules`, {
        params: { per_page: 50, 'include[]': ['items'] },
      })
    ),

  discussions: (courseId) =>
    cached(`disc:${courseId}`, 180_000, () =>
      canvasFetch(`/api/v1/courses/${courseId}/discussion_topics`, {
        params: { per_page: 40, order_by: 'recent_activity' },
      })
    ),

  calendarEvents: (startDate, endDate) =>
    cached(`cal:${startDate}:${endDate}`, 120_000, () =>
      canvasFetch('/api/v1/calendar_events', {
        params: {
          type: 'event',
          start_date: startDate,
          end_date: endDate,
          per_page: 100,
        },
      })
    ),

  submissions: (courseId, assignmentId) =>
    canvasFetch(
      `/api/v1/courses/${courseId}/assignments/${assignmentId}/submissions/self`,
      { params: { 'include[]': ['submission_comments', 'rubric_assessment'] } }
    ),
};
