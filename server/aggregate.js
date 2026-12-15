import { getConfig } from './store.js';
import { api } from './canvas.js';
import { buildDemo } from './demo.js';

const DAY = 86400_000;

/** 归一化 Canvas 课程对象 */
/** 已提交/已批改的作业（与前端 src/lib/format.ts 的 isDone 保持一致） */
function isDone(a) {
  const s = a && a.submission;
  if (!s) return false;
  const ws = s.workflow_state;
  if (ws === 'submitted' || ws === 'graded' || ws === 'pending_review') return true;
  // 状态没翻过来但确实交了：submitted_at 有值就说明这份作业交过
  return Boolean(s.submitted_at);
}

/** 状态未知的作业不计入任何「欠交」统计（与前端 needsAction 一致） */
function needsAction(a) {
  return !a.submission_unknown && !isDone(a);
}

function normCourse(c) {
  const teacher =
    (c.teachers && c.teachers[0] && c.teachers[0].display_name) || c.teacher || '';
  return {
    id: c.id,
    name: c.name || c.course_code || `课程 ${c.id}`,
    course_code: c.course_code || String(c.id),
    color: c.color || null,
    teacher,
    term: (c.term && c.term.name) || '',
    credits: c.credits || null,
    schedule: c.schedule || '',
    progress: typeof c.progress === 'number' ? c.progress : null,
  };
}

function normAssignment(a) {
  return {
    id: a.id,
    course_id: a.course_id,
    name: a.name,
    due_at: a.due_at,
    points_possible: a.points_possible,
    submission_types: a.submission_types || [],
    html_url: a.html_url,
    description: a.description || '',
    has_submitted_submissions: Boolean(a.has_submitted_submissions),
    submission_unknown: Boolean(a.submission_unknown),
    submission:
      a.submission && typeof a.submission === 'object'
        ? {
            workflow_state: a.submission.workflow_state,
            score: a.submission.score,
            submitted_at: a.submission.submitted_at,
            graded_at: a.submission.graded_at,
          }
        : null,
  };
}

/** 真实 Canvas 数据聚合（并发拉取，失败降级） */
async function buildLive() {
  const cfg = getConfig();
  const [self, coursesRaw] = await Promise.all([api.self(), api.courses()]);
  const courses = (coursesRaw || []).map(normCourse);

  const activeIds = courses.map((c) => c.id);

  const [assignLists, anns, missing, todo] = await Promise.all([
    // 带 ok 标记：拉失败和「这门课没作业」必须能区分，否则界面上会凭空多出
    // 一堆「未提交」。失败的课整批标 submission_unknown。
    Promise.all(
      activeIds.map((id) =>
        api.assignments(id).then(
          (list) => ({ id, list: list || [], ok: true }),
          () => ({ id, list: [], ok: false })
        )
      )
    ),
    api.announcements(activeIds).catch(() => []),
    api.missing().catch(() => []),
    api.todo().catch(() => []),
  ]);

  const assignments = assignLists.flatMap((r) =>
    (r.list || []).map((a) =>
      normAssignment(r.ok ? a : { ...a, submission_unknown: !a.submission })
    )
  );

  // 成绩：逐门课取 enrollment
  const grades = {};
  await Promise.all(
    activeIds.map(async (id) => {
      try {
        const en = await api.enrollments(id);
        const e = (en || [])[0];
        if (e && e.computed_current_score != null) {
          grades[id] = {
            current: e.computed_current_score,
            possible: 100,
            letter: e.computed_current_grade || '',
            weight: 1,
          };
        }
      } catch {
        /* ignore */
      }
    })
  );

  const annsNorm = (anns || []).map((a) => ({
    id: a.id,
    course_id: a.course_id || (a.context_code || '').replace('course_', ''),
    title: a.title,
    message: (a.message || '').replace(/<[^>]+>/g, '').slice(0, 400),
    posted_at: a.posted_at,
    author: (a.author && a.author.display_name) || '',
  }));

  return {
    demo: false,
    user: {
      name: (self && self.name) || (cfg.user && cfg.user.name) || '同学',
      short_name: (self && self.short_name) || '',
      avatar: (self && self.avatar_url) || null,
      school: '同济大学',
    },
    courses,
    assignments,
    announcements: annsNorm,
    grades,
    missing: (missing || []).map(normAssignment),
    todo: (todo || []).map((t) => ({
      type: t.type,
      assignment: t.assignment ? normAssignment(t.assignment) : null,
      course_id: t.course_id,
    })),
    files: [],
    replay: [],
  };
}

/** 主聚合：真实数据优先，未登录时回落到演示数据 */
export { normCourse, normAssignment };

export async function buildDashboard() {
  const cfg = getConfig();
  if (cfg.mode === 'none') {
    const d = buildDemo();
    return { ...d, generated_at: Date.now() };
  }
  try {
    const live = await buildLive();
    return { ...live, generated_at: Date.now() };
  } catch (err) {
    if (err && (err.status === 401 || err.status === 403)) {
      const d = buildDemo();
      return {
        ...d,
        demo: true,
        authError: err.message || '登录已失效',
        generated_at: Date.now(),
      };
    }
    throw err;
  }
}

/** 统计信息：DDL 分布、周负载 */
export function computeStats(dash) {
  const t = Date.now();
  const withDue = dash.assignments.filter((a) => a.due_at && needsAction(a));
  const upcoming = withDue
    .filter((a) => new Date(a.due_at).getTime() > t - DAY)
    .sort((a, b) => new Date(a.due_at) - new Date(b.due_at));

  const overdue = withDue.filter((a) => new Date(a.due_at).getTime() < t);

  const next7 = upcoming.filter((a) => new Date(a.due_at).getTime() < t + 7 * DAY);

  // 未来 14 天每天的 DDL 数量
  const load = [];
  for (let i = 0; i < 14; i += 1) {
    const dayStart = new Date();
    dayStart.setHours(0, 0, 0, 0);
    const s = dayStart.getTime() + i * DAY;
    const e = s + DAY;
    load.push({
      date: new Date(s).toISOString(),
      count: withDue.filter((a) => {
        const d = new Date(a.due_at).getTime();
        return d >= s && d < e;
      }).length,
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
