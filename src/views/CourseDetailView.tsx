import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  FolderOpen,
  Megaphone,
  Video,
  ExternalLink,
  Loader2,
  User,
  Hash,
  Award,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import type { Announcement, Assignment, Course, Dashboard, SignRecord } from '../lib/api';
import { api, SIGN_STATE_LABEL } from '../lib/api';
import { DdlGroups } from '../components/Ddl';
import { courseColor, fmtBytes, fmtDay, fmtTime, isDone, isSubmissionUnknown, relTime, splitCourseName, textOf } from '../lib/format';

type Detail = {
  course: Course;
  assignments: Assignment[];
  announcements: Announcement[];
  files: { id: number; display_name: string; size: number; updated_at: string }[];
  modules: unknown[];
  discussions: unknown[];
};

const TABS = [
  { key: 'ddl', label: '作业', icon: FileText },
  { key: 'score', label: '成绩', icon: Award },
  { key: 'sign', label: '签到', icon: ClipboardCheck },
  { key: 'ann', label: '通知', icon: Megaphone },
  { key: 'files', label: '文件', icon: FolderOpen },
  { key: 'replay', label: '录课回看', icon: Video },
] as const;

export default function CourseDetailView({
  courseId,
  dash,
  onBack,
  onPick,
}: {
  courseId: string;
  dash: Dashboard;
  onBack: () => void;
  /** 点作业卡片打开详情弹窗（正文、附件、得分） */
  onPick: (a: Assignment) => void;
}) {
  const [tab, setTab] = useState<(typeof TABS)[number]['key']>('ddl');
  const [detail, setDetail] = useState<Detail | null>(null);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(true);
  const [signs, setSigns] = useState<SignRecord[] | null>(null);
  const [signErr, setSignErr] = useState('');

  const fallback = useMemo<Detail | null>(() => {
    const c = dash.courses.find((x) => String(x.id) === String(courseId));
    if (!c) return null;
    return {
      course: c,
      assignments: dash.assignments.filter((a) => String(a.course_id) === String(courseId)),
      announcements: dash.announcements.filter((a) => String(a.course_id) === String(courseId)),
      files: dash.files,
      modules: [],
      discussions: [],
    };
  }, [dash, courseId]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setErr('');
    api
      .course(courseId)
      .then((d) => {
        if (alive) setDetail(d as Detail);
      })
      .catch((e) => {
        if (alive) setErr((e as Error).message);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [courseId]);

  // 换课程时清掉上一门课的签到记录，否则会串课显示
  useEffect(() => {
    setSigns(null);
    setSignErr('');
  }, [courseId]);

  // 签到记录按需拉：进课程页不预先请求，点开「签到」再取，避免拖慢首屏
  useEffect(() => {
    if (tab !== 'sign' || signs !== null) return;
    let alive = true;
    setSignErr('');
    api
      .attendance(courseId)
      .then((list) => {
        if (alive) setSigns(list);
      })
      .catch((e) => {
        if (alive) {
          setSigns([]);
          setSignErr((e as Error).message);
        }
      });
    return () => {
      alive = false;
    };
  }, [tab, courseId, signs]);

  const data = detail || fallback;
  if (!data) {
    return (
      <div className="empty card" style={{ marginTop: 20 }}>
        <div>找不到这门课程</div>
        <button className="btn btn-sm" data-variant="ghost" onClick={onBack}>
          返回课程列表
        </button>
      </div>
    );
  }

  const c = data.course;
  const color = courseColor(c.id, c.color);
  const nm = splitCourseName(c.name, c.course_code);

  return (
    <div className="fade-in">
      <button
        className="link-btn"
        onClick={onBack}
        style={{ marginBottom: 14, color: 'var(--ink-3)' }}
      >
        <ArrowLeft size={13} /> 所有课程
      </button>

      <div className="detail-hero" style={{ ['--c' as string]: color }}>
        {nm.code && <div className="detail-code">{nm.code}</div>}
        <h1 className="detail-title">{nm.name}</h1>
        <div className="detail-meta">
          {c.teacher && (
            <span>
              <User size={12} /> {c.teacher}
            </span>
          )}
          {c.credits && (
            <span>
              <Hash size={12} /> {c.credits} 学分
            </span>
          )}
          {c.schedule && (
            <span>
              <CalendarDays size={12} /> {c.schedule}
            </span>
          )}
          {textOf(c.term) && <span>{textOf(c.term)}</span>}
        </div>
      </div>

      <div className="tabs">
        {TABS.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.key}
              className="tab"
              data-active={tab === t.key}
              onClick={() => setTab(t.key)}
            >
              <Icon size={13} style={{ verticalAlign: -2, marginRight: 5 }} />
              {t.label}
              {t.key === 'ddl' && ` ${data.assignments.length}`}
              {t.key === 'sign' && signs && signs.length ? ` ${signs.length}` : ''}
              {t.key === 'ann' && ` ${data.announcements.length}`}
            </button>
          );
        })}
      </div>

      {err && (
        <div className="error-box" style={{ marginBottom: 14 }}>
          {err}
        </div>
      )}
      {loading && !detail && (
        <div className="subtle" style={{ marginBottom: 12 }}>
          <Loader2 size={13} style={{ verticalAlign: -2 }} className="spin" /> 正在从 Canvas 加载课程详情…
        </div>
      )}

      {tab === 'ddl' && (
        <DdlGroups assignments={data.assignments} courses={dash.courses} onPick={onPick} />
      )}

      {tab === 'score' && <ScoreTab assignments={data.assignments} />}

      {tab === 'sign' && <SignTab records={signs} err={signErr} />}

      {tab === 'ann' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {data.announcements.map((n) => (
            <div className="card" key={n.id} style={{ padding: '16px 18px' }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
                <div style={{ fontSize: 14, fontWeight: 650 }}>{n.title}</div>
                <div className="subtle" style={{ marginLeft: 'auto', flex: 'none', fontSize: 11.5 }}>
                  {n.author ? `${n.author} · ` : ''}
                  {relTime(n.posted_at)}
                </div>
              </div>
              <p
                style={{
                  margin: '8px 0 0',
                  fontSize: 12.5,
                  color: 'var(--ink-2)',
                  lineHeight: 1.72,
                  whiteSpace: 'pre-wrap',
                }}
              >
                {n.message}
              </p>
            </div>
          ))}
          {data.announcements.length === 0 && (
            <div className="empty card">
              <Megaphone size={24} />
              <div>这门课还没有通知</div>
            </div>
          )}
        </div>
      )}

      {tab === 'files' && (
        <div className="card" style={{ overflow: 'hidden' }}>
          {data.files.length === 0 ? (
            <div className="empty">
              <FolderOpen size={24} />
              <div>暂无文件</div>
            </div>
          ) : (
            data.files.map((f, i) => (
              <div
                key={f.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  padding: '12px 16px',
                  borderTop: i === 0 ? 0 : '1px solid var(--line-soft)',
                }}
              >
                <FileText size={15} style={{ color: 'var(--ink-3)', flex: 'none' }} />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div
                    style={{
                      fontSize: 13,
                      fontWeight: 550,
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {f.display_name}
                  </div>
                  <div className="subtle" style={{ fontSize: 11 }}>
                    {fmtBytes(f.size)} · {relTime(f.updated_at)}
                  </div>
                </div>
                <button className="icon-btn" title="在 Canvas 打开">
                  <ExternalLink size={14} />
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'replay' && (
        <div className="card" style={{ padding: 20 }}>
          <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
            <div
              style={{
                width: 44,
                height: 44,
                borderRadius: 12,
                background: 'linear-gradient(140deg,#10322c,#1a5147)',
                display: 'grid',
                placeItems: 'center',
                color: '#fff',
                flex: 'none',
              }}
            >
              <Video size={19} />
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 14, fontWeight: 650 }}>本课程录课回看</div>
              <p
                style={{
                  margin: '5px 0 0',
                  fontSize: 12.5,
                  color: 'var(--ink-3)',
                  lineHeight: 1.7,
                }}
              >
                录课在「智慧教学媒体资源管理平台」上，需要同济统一身份认证。点击后在应用内嵌窗口打开，
                按课程名搜索即可找到本课程的全部课次。
              </p>
              <button
                className="btn btn-sm"
                data-variant="primary"
                style={{ marginTop: 12 }}
                onClick={() => {
                  location.hash = '#/replay';
                }}
              >
                <Video size={13} /> 打开录课回看
              </button>
            </div>
          </div>
        </div>
      )}

      {c.schedule && tab === 'ddl' && (
        <div className="subtle" style={{ marginTop: 16, fontSize: 11.5 }}>
          上课时间：{c.schedule}
        </div>
      )}

      <div style={{ height: 40 }} />
      <div className="subtle" style={{ fontSize: 11, textAlign: 'center' }}>
        数据来自 canvas.tongji.edu.cn · 最近更新 {fmtDay(new Date(dash.generated_at))}{' '}
        {fmtTime(new Date(dash.generated_at))}
      </div>
    </div>
  );
}

/** 课程内的点名签到：来自同济 LTI 签到子系统，按签到号倒序 */
function SignTab({ records, err }: { records: SignRecord[] | null; err: string }) {
  if (records === null) {
    return (
      <div className="subtle" style={{ padding: '18px 2px' }}>
        <Loader2 size={13} style={{ verticalAlign: -2 }} className="spin" /> 正在读取签到记录…
      </div>
    );
  }

  if (!records.length) {
    return (
      <div className="empty card">
        <ClipboardCheck size={24} />
        <div>这门课还没有签到记录</div>
        <div className="subtle" style={{ fontSize: 11.5, marginTop: 4 }}>
          {err || '老师发起点名后，这里会显示每一次的签到状态'}
        </div>
      </div>
    );
  }

  const ok = records.filter((r) => r.state === 'NORMAL' || r.state === 'AMEND').length;
  const bad = records.filter((r) => r.state === 'TRUANT' || r.state === 'UNNORMAL').length;
  const leave = records.filter((r) =>
    ['LEAVE', 'SICK_LEAVE', 'PERSONAL_LEAVE', 'LATE', 'LEAVE_EARLY'].includes(r.state)
  ).length;

  return (
    <div>
      <div className="score-hero">
        <div className="score-main">
          <div className="score-label">已签到</div>
          <div className="score-big">
            {ok}
            <span className="score-of">/ {records.length}</span>
          </div>
          <div className="score-sub">
            {bad ? `缺勤 ${bad} 次` : '没有缺勤'}
            {leave ? ` · 迟到请假 ${leave} 次` : ''}
          </div>
        </div>
      </div>

      <div className="card" style={{ overflow: 'hidden', marginTop: 14 }}>
        {records.map((r, i) => {
          const good = r.state === 'NORMAL' || r.state === 'AMEND';
          const neutral = ['LEAVE', 'SICK_LEAVE', 'PERSONAL_LEAVE', 'ETC'].includes(r.state);
          const Icon = good ? CheckCircle2 : neutral ? ClipboardCheck : XCircle;
          const tone = good ? 'var(--ok)' : neutral ? 'var(--ink-3)' : 'var(--danger)';
          return (
            <div
              key={r.id || r.rollcallNum}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                padding: '12px 16px',
                borderTop: i === 0 ? 0 : '1px solid var(--line-soft)',
              }}
            >
              <Icon size={15} style={{ color: tone, flex: 'none' }} />
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontSize: 13, fontWeight: 550 }}>第 {r.rollcallNum} 次点名</div>
                <div className="subtle" style={{ fontSize: 11 }}>
                  {fmtDay(new Date(r.createdDate))} {fmtTime(new Date(r.createdDate))}
                </div>
              </div>
              <span
                className="pill"
                data-tone={good ? 'ok' : neutral ? undefined : 'danger'}
                style={{ flex: 'none' }}
              >
                {SIGN_STATE_LABEL[r.state] || r.state}
              </span>
            </div>
          );
        })}
      </div>

      {err && (
        <div className="subtle" style={{ marginTop: 10, fontSize: 11.5 }}>
          {err}
        </div>
      )}
    </div>
  );
}

/** 课程内的作业成绩：Canvas 里已批改的作业得分，按占比列出 */
function ScoreTab({ assignments }: { assignments: Assignment[] }) {
  const scored = assignments
    .filter((a) => a.submission && a.submission.score !== null && a.submission.score !== undefined)
    .sort((a, b) => (a.due_at || '').localeCompare(b.due_at || ''));

  const graded = scored.filter((a) => a.submission?.workflow_state === 'graded');
  let got = 0;
  let possible = 0;
  for (const a of graded) {
    got += Number(a.submission?.score) || 0;
    possible += Number(a.points_possible) || 0;
  }
  // 同济很多作业的 points_possible 是 0（老师没设满分），这时算比率没有意义，
  // 改看平均分，避免出现「100 / — · 得分率 0.0%」这种自相矛盾的展示。
  const hasPossible = possible > 0;
  const avg = graded.length ? got / graded.length : 0;
  const pct = hasPossible ? (got / possible) * 100 : avg;

  // 「待批改」= 交了但还没出分。判据必须和表格、首页共用 isDone，
  // 否则会出现「表格写待批改、侧栏计数却把它算成未提交」的自相矛盾。
  const pending = assignments.filter(
    (a) => isDone(a) && a.submission?.workflow_state !== 'graded'
  );
  // 状态未知的不计入「未提交」：没取到就说没取到，不能凭空算成欠交。
  const unknown = assignments.filter(isSubmissionUnknown).length;
  const missing = assignments.filter((a) => !isDone(a) && !isSubmissionUnknown(a)).length;

  if (!assignments.length) {
    return (
      <div className="empty card">
        <Award size={24} />
        <div>这门课还没有作业</div>
      </div>
    );
  }

  return (
    <div>
      <div className="score-hero">
        <div className="score-main">
          <div className="score-label">作业得分</div>
          {graded.length ? (
            hasPossible ? (
              <div className="score-big">
                {got.toFixed(got % 1 ? 1 : 0)}
                <span className="score-of">/ {possible}</span>
              </div>
            ) : (
              <div className="score-big">
                {avg.toFixed(avg % 1 ? 1 : 0)}
                <span className="score-of">平均分</span>
              </div>
            )
          ) : (
            <div className="score-big" data-empty="true">
              暂无成绩
            </div>
          )}
          <div className="score-sub">
            {graded.length
              ? hasPossible
                ? `已批改 ${graded.length} 项 · 得分率 ${pct.toFixed(1)}%`
                : `已批改 ${graded.length} 项 · 老师未设满分，显示平均分`
              : '还没有批改完成的作业'}
          </div>
        </div>
        <div className="score-side">
          <div className="score-side-row">
            <span>待批改</span>
            <strong>{pending.length}</strong>
          </div>
          <div className="score-side-row">
            <span>未提交</span>
            <strong>{missing}</strong>
          </div>
          {unknown > 0 && (
            <div className="score-side-row">
              <span title="取数失败，无法判断是否已提交">状态未知</span>
              <strong>{unknown}</strong>
            </div>
          )}
          <div className="score-side-row">
            <span>作业总数</span>
            <strong>{assignments.length}</strong>
          </div>
        </div>
      </div>

      {graded.length > 0 && (hasPossible || graded.length > 1) && (
        <div className="card score-bar-card">
          <div className="side-title" style={{ marginBottom: 10 }}>
            <TrendingUp size={13} /> {hasPossible ? '得分率' : '各次得分'}
          </div>
          {hasPossible ? (
            <div className="score-track">
              <div className="score-fill" style={{ width: `${Math.min(100, pct)}%` }} />
            </div>
          ) : (
            <div className="score-spark">
              {graded.map((a) => (
                <div className="score-spark-col" key={a.id}>
                  <span className="score-spark-n">{Number(a.submission?.score) || 0}</span>
                  <i style={{ height: `${Math.min(100, Number(a.submission?.score) || 0)}%` }} />
                </div>
              ))}
            </div>
          )}
          <div className="subtle" style={{ fontSize: 11, marginTop: 7 }}>
            {hasPossible
              ? '已批改作业的加权得分率（按满分加权）。Canvas 上的成绩不一定是最终成绩，以老师录入为准。'
              : '这些作业老师没有设置满分，因此按每次得分直接展示。Canvas 上的成绩不一定是最终成绩，以老师录入为准。'}
          </div>
        </div>
      )}

      <div className="card" style={{ overflow: 'hidden', marginTop: 14 }}>
        <table className="grade-table score-table">
          <thead>
            <tr>
              <th style={{ width: hasPossible ? '52%' : '64%' }}>作业</th>
              <th>得分</th>
              {hasPossible && <th className="col-full">满分</th>}
              <th>状态</th>
            </tr>
          </thead>
          <tbody>
            {assignments
              .slice()
              .sort((a, b) => (b.due_at || '').localeCompare(a.due_at || ''))
              .map((a) => {
                const sc = a.submission?.score;
                const state = a.submission?.workflow_state;
                // 别只看 workflow_state：有些提交状态没翻过来（老师改过提交类型、
                // 小组作业由组员代交、重交窗口关闭后状态被回写），但 submitted_at
                // 有值。这里和首页共用 isDone，避免同一个作业两个页面说法不一样。
                const done = isDone(a);
                const label =
                  state === 'graded'
                    ? '已批改'
                    : isSubmissionUnknown(a)
                    ? '状态未知'
                    : done
                    ? '待批改'
                    : '未提交';
                return (
                  <tr key={a.id}>
                    <td>
                      <div style={{ fontWeight: 550, fontSize: 13 }}>{a.name}</div>
                      {a.due_at && (
                        <div className="subtle" style={{ fontSize: 11 }}>
                          截止 {fmtDay(new Date(a.due_at))} {fmtTime(new Date(a.due_at))}
                        </div>
                      )}
                    </td>
                    <td
                      className="score-cell"
                      data-low={
                        hasPossible &&
                        sc !== null &&
                        sc !== undefined &&
                        Number(sc) < Number(a.points_possible || 0) * 0.6
                      }
                    >
                      {sc === null || sc === undefined ? '—' : Number(sc)}
                    </td>
                    {hasPossible && (
                      <td className="subtle col-full">{a.points_possible ?? '—'}</td>
                    )}
                    <td>
                      <span className="pill" data-tone={state === 'graded' ? 'ok' : label === '未提交' ? 'warn' : undefined}>
                        {label}
                      </span>                    </td>
                  </tr>
                );
              })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
