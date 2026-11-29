import { useMemo } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Flame,
  Megaphone,
  Play,
  Sparkles,
  Timer,
  TrendingUp,
} from 'lucide-react';
import type { Assignment, Dashboard } from '../lib/api';
import { DdlGroups } from '../components/Ddl';
import {
  courseColor,
  fmtDay,
  fmtTime,
  humanize,
  isDone,
  msLeft,
  relTime,
  splitCourseName,
  urgency,
} from '../lib/format';

export default function HomeView({
  dash,
  onPick,
  onCourse,
  onReplay,
  onAllDdl,
  onAllAnn,
}: {
  dash: Dashboard;
  onPick: (a: Assignment) => void;
  onCourse: (id: string) => void;
  onReplay: () => void;
  onAllDdl: () => void;
  onAllAnn: () => void;
}) {
  const courseMap = useMemo(() => {
    const m = new Map<string, (typeof dash.courses)[number]>();
    dash.courses.forEach((c) => m.set(String(c.id), c));
    return m;
  }, [dash.courses]);

  const { focus, upcoming, todayCount, weekCount, overdueCount } = useMemo(() => {
    const now = Date.now();
    const withDue = dash.assignments.filter((a) => a.due_at && !isDone(a));
    const sorted = [...withDue].sort(
      (a, b) => new Date(a.due_at!).getTime() - new Date(b.due_at!).getTime()
    );
    const nextFocus = sorted.find((a) => new Date(a.due_at!).getTime() > now) || sorted[0];

    const overdue = withDue.filter((a) => new Date(a.due_at!).getTime() < now);
    const today = withDue.filter((a) => {
      const d = new Date(a.due_at!);
      const n = new Date();
      return (
        d.getDate() === n.getDate() &&
        d.getMonth() === n.getMonth() &&
        d.getFullYear() === n.getFullYear()
      );
    });
    const week = withDue.filter((a) => {
      const t = new Date(a.due_at!).getTime();
      return t > now && t < now + 7 * 86400_000;
    });

    return {
      focus: nextFocus,
      upcoming: sorted.filter((a) => new Date(a.due_at!).getTime() > now).slice(0, 8),
      todayCount: today.length,
      weekCount: week.length,
      overdueCount: overdue.length,
    };
  }, [dash.assignments]);

  const loadMax = Math.max(1, ...dash.stats.load.map((l) => l.count));

  return (
    <div className="fade-in">
      <div className="hero">
        {focus ? (
          <FocusCard
            a={focus}
            courseName={(() => {
              const c = courseMap.get(String(focus.course_id));
              return c ? splitCourseName(c.name, c.course_code).name : undefined;
            })()}
            color={courseColor(focus.course_id, courseMap.get(String(focus.course_id))?.color)}
            onOpen={() => onPick(focus)}
          />
        ) : (
          <div className="focus">
            <div className="focus-label">
              <span className="dot" style={{ background: 'var(--ok)', boxShadow: '0 0 0 4px color-mix(in srgb, var(--ok) 22%, transparent)' }} />
              接下来
            </div>
            <div className="focus-empty">
              <CheckCircle2 size={30} style={{ opacity: 0.6 }} />
              <div>没有待提交的作业</div>
            </div>
          </div>
        )}

        <div className="stats">
          <Stat
            label="今日截止"
            icon={<Timer size={13} />}
            value={todayCount}
            unit="项"
            tone={todayCount > 0 ? 'danger' : undefined}
          />
          <Stat
            label="本周待办"
            icon={<CalendarClock size={13} />}
            value={weekCount}
            unit="项"
          />
          <Stat
            label="已逾期"
            icon={<AlertCircle size={13} />}
            value={overdueCount}
            unit="项"
            tone={overdueCount > 0 ? 'danger' : undefined}
          />
          <Stat
            label="在修课程"
            icon={<TrendingUp size={13} />}
            value={dash.courses.length}
            unit="门"
          />
        </div>
      </div>

      <div className="section" style={{ marginTop: 20 }}>
        <div className="card load-card">
          <div className="load-head">
            <div className="load-title">未来两周任务负载</div>
            <div className="load-legend">
              <Flame size={11} style={{ verticalAlign: -1, color: 'var(--accent-2)' }} /> 密集日
            </div>
          </div>
          <div className="load-bars">
            {dash.stats.load.map((l, i) => {
              const d = new Date(l.date);
              const isToday = i === 0;
              const h = l.count === 0 ? 4 : 12 + (l.count / loadMax) * 62;
              return (
                <div
                  className="load-col"
                  key={l.date}
                  data-today={isToday}
                  data-hot={l.count >= 2}
                  data-zero={l.count === 0}
                  title={`${d.getMonth() + 1}/${d.getDate()} · ${l.count} 项`}
                >
                  <div className="load-bar" style={{ height: h }}>
                    <span className="load-n">{l.count || ''}</span>
                  </div>
                  <span className="load-x">
                    {isToday ? '今' : `${d.getMonth() + 1}/${d.getDate()}`}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="cols" style={{ marginTop: 26 }}>
        <div>
          <div className="section-head">
            <h2 className="section-title">
              即将截止 <span className="count">{upcoming.length}</span>
            </h2>
            <button className="link-btn" onClick={onAllDdl}>
              查看全部 <ArrowRight size={13} />
            </button>
          </div>
          <DdlGroups
            assignments={upcoming.length ? upcoming : dash.assignments}
            courses={dash.courses}
            onPick={onPick}
          />
        </div>

        <div className="side-stack">
          <button className="replay-teaser" onClick={onReplay}>
            <h4>
              <Play size={13} style={{ verticalAlign: -2, marginRight: 5 }} />
              录课回看
            </h4>
            <p>接入 look.tongji.edu.cn 智慧教学平台，错过或没听懂的课随时重看。</p>
            <span className="go">
              打开回看 <ArrowRight size={12} />
            </span>
          </button>

          <div className="card side-card">
            <div className="side-head">
              <div className="side-title">
                <Megaphone size={13} /> 最新通知
              </div>
              <button className="link-btn" onClick={onAllAnn} style={{ fontSize: 11.5 }}>
                {dash.announcements.length} 条 <ArrowRight size={12} />
              </button>
            </div>
            {dash.announcements.slice(0, 4).map((n) => (
              <div key={n.id} className="ann-item">
                <div className="ann-title">{n.title}</div>
                <div className="ann-meta">
                  <span
                    style={{
                      width: 5,
                      height: 5,
                      borderRadius: 2,
                      background: courseColor(n.course_id, courseMap.get(String(n.course_id))?.color),
                      display: 'inline-block',
                    }}
                  />
                  {courseMap.get(String(n.course_id))?.name || '课程'}
                  <span>·</span>
                  {relTime(n.posted_at)}
                </div>
              </div>
            ))}
            {dash.announcements.length === 0 && (
              <div className="empty" style={{ padding: '20px 0' }}>
                暂无通知
              </div>
            )}
          </div>

          <div className="card side-card">
            <div className="side-head">
              <div className="side-title">
                <Sparkles size={13} /> 课程速览
              </div>
            </div>
            {dash.courses.slice(0, 6).map((c) => {
              const n = dash.assignments.filter(
                (a) => String(a.course_id) === String(c.id) && !isDone(a)
              ).length;
              return (
                <button key={c.id} className="mini-course" onClick={() => onCourse(String(c.id))}>
                  <span className="mini-dot" style={{ background: courseColor(c.id, c.color) }} />
                  <span className="mini-name">{splitCourseName(c.name, c.course_code).name}</span>
                  <span className="mini-n">{n}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 页面最底下再放一个录播入口：底栏图标偏小，长列表滑到底时这里更好点 */}
      <button className="replay-foot" onClick={onReplay}>
        <span className="replay-foot-icon">
          <Play size={15} fill="currentColor" />
        </span>
        <span className="replay-foot-text">
          <span className="replay-foot-title">录课回看</span>
          <span className="replay-foot-sub">错过或没听懂的课，随时回看</span>
        </span>
        <ArrowRight size={15} className="replay-foot-arrow" />
      </button>
    </div>
  );
}

function Stat({
  label,
  icon,
  value,
  unit,
  tone,
}: {
  label: string;
  icon: React.ReactNode;
  value: number;
  unit: string;
  tone?: string;
}) {
  return (
    <div className="stat" data-tone={tone}>
      <div className="stat-label">
        {icon}
        {label}
      </div>
      <div className="stat-value">
        {value}
        <small>{unit}</small>
      </div>
    </div>
  );
}

function FocusCard({
  a,
  courseName,
  color,
  onOpen,
}: {
  a: Assignment;
  courseName?: string;
  color: string;
  onOpen: () => void;
}) {
  const ms = msLeft(a.due_at);
  const u = urgency(a.due_at);
  const overdue = ms !== null && ms < 0;
  const d = a.due_at ? new Date(a.due_at) : null;

  const parts = (() => {
    if (ms === null) return { n: '—', u: '无截止' };
    const abs = Math.abs(ms);
    const day = Math.floor(abs / 86400_000);
    const hr = Math.floor((abs % 86400_000) / 3600_000);
    const min = Math.floor((abs % 3600_000) / 60_000);
    if (day >= 1) return { n: String(day), u: `天 ${hr} 小时` };
    if (hr >= 1) return { n: String(hr), u: `小时 ${min} 分` };
    return { n: String(Math.max(min, 1)), u: '分钟' };
  })();

  return (
    <div className="focus">
      <div className="focus-label">
        <span
          className="dot"
          style={
            overdue
              ? undefined
              : { background: 'var(--ok)', boxShadow: '0 0 0 4px color-mix(in srgb, var(--ok) 22%, transparent)' }
          }
        />
        {overdue ? '已逾期' : u === 'critical' ? '今天截止' : '最近截止'}
      </div>

      <div className="focus-course">
        <i style={{ background: color }} />
        {courseName || '课程'}
      </div>
      <h3 className="focus-title">{a.name}</h3>

      <div className="focus-foot">
        <div>
          <div className="countdown">
            {overdue && <span style={{ fontSize: 20, opacity: 0.7 }}>逾期</span>}
            <span className="num">{parts.n}</span>
            <span className="unit">{parts.u}</span>
          </div>
          <div className="countdown-note">
            {d ? `${fmtDay(d)} ${fmtTime(d)} 截止` : '无截止时间'} · 满分{' '}
            {a.points_possible ?? '—'}
          </div>
        </div>
        <button className="focus-cta" onClick={onOpen}>
          查看详情 <ArrowRight size={13} />
        </button>
      </div>
    </div>
  );
}

export { humanize };
