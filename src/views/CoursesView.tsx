import { useMemo } from 'react';
import { ArrowRight, BookOpen, User, Clock3 } from 'lucide-react';
import type { Course, Dashboard } from '../lib/api';
import { courseColor, needsAction, msLeft, splitCourseName, textOf, urgency } from '../lib/format';

export default function CoursesView({
  dash,
  courses,
  onOpen,
}: {
  dash: Dashboard;
  courses: Course[];
  onOpen: (id: string) => void;
}) {
  const info = useMemo(() => {
    const m = new Map<
      string,
      { next?: { name: string; due: string | null }; open: number }
    >();
    for (const c of dash.courses) {
      const list = dash.assignments
        .filter((a) => String(a.course_id) === String(c.id) && needsAction(a))
        .sort((x, y) => {
          const dx = x.due_at ? new Date(x.due_at).getTime() : Infinity;
          const dy = y.due_at ? new Date(y.due_at).getTime() : Infinity;
          return dx - dy;
        });
      const future = list.filter((a) => a.due_at && new Date(a.due_at).getTime() > Date.now());
      const nxt = future[0] || list[0];
      m.set(String(c.id), {
        next: nxt ? { name: nxt.name, due: nxt.due_at } : undefined,
        open: list.length,
      });
    }
    return m;
  }, [dash]);

  if (courses.length === 0) {
    return (
      <div className="empty card" style={{ marginTop: 20 }}>
        <BookOpen size={28} />
        <div>没有匹配的课程</div>
      </div>
    );
  }

  return (
    <div className="fade-in">
      <div className="course-grid">
        {courses.map((c) => {
          const color = courseColor(c.id, c.color);
          const meta = info.get(String(c.id));
          const g = dash.grades[String(c.id)];
          const nm = splitCourseName(c.name, c.course_code);
          return (
            <button
              key={c.id}
              className="course-card"
              style={{ ['--c' as string]: color }}
              onClick={() => onOpen(String(c.id))}
            >
              <div className="course-code">
                <span>{nm.code || textOf(c.term)}</span>
                {meta && meta.open > 0 && (
                  <span className="pill" data-tone="warn" style={{ height: 20, fontSize: 10.5 }}>
                    {meta.open} 项待办
                  </span>
                )}
              </div>
              <h3 className="course-name">{nm.name}</h3>
              {(c.teacher || c.credits || c.term) && (
                <div className="course-teacher">
                  {c.teacher && (
                    <>
                      <User size={11} style={{ verticalAlign: -1, marginRight: 3 }} />
                      {c.teacher}
                    </>
                  )}
                  {c.credits ? `${c.teacher ? ' · ' : ''}${c.credits} 学分` : ''}
                  {!c.teacher && !c.credits ? textOf(c.term) : ''}
                </div>
              )}

              {typeof c.progress === 'number' ? (
                <div className="course-progress">
                  <div className="progress-track">
                    <div className="progress-fill" style={{ width: `${Math.round(c.progress * 100)}%` }} />
                  </div>
                  <span className="progress-num">{Math.round(c.progress * 100)}%</span>
                </div>
              ) : g ? (
                <div className="course-progress">
                  <div className="progress-track">
                    <div className="progress-fill" style={{ width: `${g.current}%` }} />
                  </div>
                  <span className="progress-num">{g.current}</span>
                </div>
              ) : (
                <div style={{ height: 5, marginTop: 14 }} />
              )}

              <div className="course-next">
                {meta?.next ? (
                  <>
                    <Clock3 size={11} style={{ flex: 'none', color: 'var(--ink-4)' }} />
                    <span className="t">{meta.next.name}</span>
                    <span className="due" data-u={urgency(meta.next.due)}>
                      {dueShort(meta.next.due)}
                    </span>
                  </>
                ) : (
                  <>
                    <span className="t" style={{ color: 'var(--ink-4)' }}>
                      暂无待办作业
                    </span>
                    <ArrowRight size={12} style={{ marginLeft: 'auto', color: 'var(--ink-4)' }} />
                  </>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function dueShort(due: string | null): string {
  const ms = msLeft(due);
  if (ms === null) return '无截止';
  const abs = Math.abs(ms);
  const d = Math.floor(abs / 86400_000);
  const h = Math.floor((abs % 86400_000) / 3600_000);
  if (ms < 0) return d > 0 ? `逾期 ${d} 天` : `逾期 ${h} 小时`;
  if (d >= 1) return `${d} 天后`;
  if (h >= 1) return `${h} 小时后`;
  return '即将截止';
}
