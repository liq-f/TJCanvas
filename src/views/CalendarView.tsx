import { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import type { Assignment, Dashboard } from '../lib/api';
import { DdlGroups } from '../components/Ddl';
import { courseColor, fmtTime, isDone, urgency } from '../lib/format';

const DAY = 86400_000;
const WEEK = ['一', '二', '三', '四', '五', '六', '日'];

export default function CalendarView({
  dash,
  onPick,
}: {
  dash: Dashboard;
  onPick: (a: Assignment) => void;
}) {
  const [offset, setOffset] = useState(0); // 以周为单位
  const [selected, setSelected] = useState<string | null>(null);
  const [showDone, setShowDone] = useState(false);
  const gridRef = useRef<HTMLDivElement>(null);

  // 手机上日历可横向滚动，回到本周时自动把今天滚到中间
  useEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;
    const el = grid.querySelector<HTMLElement>('.cal-day[data-today="true"]');
    if (!el) return;
    if (grid.scrollWidth <= grid.clientWidth) return;
    grid.scrollLeft = Math.max(
      0,
      el.offsetLeft - grid.clientWidth / 2 + el.offsetWidth / 2
    );
  }, [offset]);

  const base = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    // 周一为一周起点
    const dow = (d.getDay() + 6) % 7;
    d.setDate(d.getDate() - dow + offset * 7);
    return d;
  }, [offset]);

  const days = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) => {
        const s = new Date(base.getTime() + i * DAY);
        const e = s.getTime() + DAY;
        const items = dash.assignments.filter((a) => {
          if (!a.due_at) return false;
          const t = new Date(a.due_at).getTime();
          return t >= s.getTime() && t < e;
        });
        return { date: s, items };
      }),
    [base, dash.assignments]
  );

  const selItems = useMemo(() => {
    if (!selected) return null;
    return dash.assignments.filter(
      (a) => a.due_at && new Date(a.due_at).toDateString() === selected
    );
  }, [selected, dash.assignments]);

  const noDue = dash.assignments.filter((a) => !a.due_at && !isDone(a));
  const doneCount = dash.assignments.filter((a) => isDone(a)).length;

  return (
    <div className="fade-in">
      <div className="card" style={{ padding: '16px 18px', marginBottom: 18 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
          <CalendarDays size={15} style={{ color: 'var(--ink-3)' }} />
          <div style={{ fontSize: 13.5, fontWeight: 650 }}>
            {base.getFullYear()} 年 {base.getMonth() + 1} 月
          </div>
          <div style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
            <button className="icon-btn" style={{ width: 28, height: 28 }} onClick={() => setOffset((o) => o - 1)}>
              <ChevronLeft size={14} />
            </button>
            <button
              className="btn btn-sm"
              data-variant="ghost"
              onClick={() => setOffset(0)}
              style={{ height: 28 }}
            >
              本周
            </button>
            <button className="icon-btn" style={{ width: 28, height: 28 }} onClick={() => setOffset((o) => o + 1)}>
              <ChevronRight size={14} />
            </button>
          </div>
        </div>

        <div className="cal-grid" ref={gridRef}>
          {days.map((d, i) => {
            const key = d.date.toDateString();
            const isToday = key === new Date().toDateString();
            const isSel = key === selected;
            const hasOverdue = d.items.some((a) => urgency(a.due_at) === 'overdue');
            const isPast = d.date.getTime() + DAY <= new Date().setHours(0, 0, 0, 0);
            return (
              <button
                key={key}
                className="cal-day"
                data-today={isToday}
                data-sel={isSel}
                data-past={isPast}
                data-empty={d.items.length === 0}
                onClick={() => setSelected(isSel ? null : key)}
              >
                <div className="cal-day-head">
                  <span className="cal-dow">周{WEEK[i]}</span>
                  <span className="cal-num">{d.date.getDate()}</span>
                  {d.items.length > 0 && <span className="cal-count">{d.items.length}</span>}
                </div>
                <div className="cal-day-body">
                  {d.items.slice(0, 3).map((a) => (
                    <div
                      key={a.id}
                      className="cal-chip"
                      data-done={isDone(a)}
                      style={{ ['--c' as string]: courseColor(a.course_id) }}
                    >
                      <span className="cal-chip-time">{a.due_at ? fmtTime(new Date(a.due_at)) : ''}</span>
                      <span className="cal-chip-name">{a.name}</span>
                    </div>
                  ))}
                  {d.items.length > 3 && (
                    <div className="cal-more">还有 {d.items.length - 3} 项</div>
                  )}
                  {d.items.length === 0 && <div className="cal-idle">空闲</div>}
                </div>
                {hasOverdue && <span className="cal-dot" data-tone="danger" />}
              </button>
            );
          })}
        </div>
      </div>

      {selItems && (
        <div style={{ marginBottom: 18 }}>
          <div className="section-head">
            <h2 className="section-title">
              {new Date(selected!).getMonth() + 1} 月 {new Date(selected!).getDate()} 日
              <span className="count">{selItems.length}</span>
            </h2>
            <button className="link-btn" onClick={() => setSelected(null)}>
              收起
            </button>
          </div>
          <DdlGroups assignments={selItems} courses={dash.courses} onPick={onPick} />
        </div>
      )}

      <div className="section-head">
        <h2 className="section-title">
          全部待办 <span className="count">{dash.assignments.filter((a) => !isDone(a)).length}</span>
        </h2>
        {doneCount > 0 && (
          <button className="link-btn" onClick={() => setShowDone((v) => !v)}>
            {showDone ? '隐藏已提交' : `显示已提交的 ${doneCount} 项`}
          </button>
        )}
      </div>
      <DdlGroups
        assignments={dash.assignments}
        courses={dash.courses}
        onPick={onPick}
        hideDone={!showDone}
      />

      {noDue.length > 0 && (
        <div style={{ marginTop: 22 }}>
          <div className="section-head">
            <h2 className="section-title">
              无截止日期 <span className="count">{noDue.length}</span>
            </h2>
          </div>
          <div className="ddl-list">
            {noDue.map((a) => (
              <NoDueItem key={a.id} a={a} dash={dash} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function NoDueItem({ a, dash }: { a: Assignment; dash: Dashboard }) {
  const c = dash.courses.find((x) => String(x.id) === String(a.course_id));
  return (
    <div className="ddl-item" style={{ cursor: 'default' }}>
      <span className="ddl-accent" style={{ ['--c' as string]: courseColor(a.course_id, c?.color) }} />
      <span className="ddl-body">
        <span className="ddl-name">{a.name}</span>
        <span className="ddl-meta">
          <span className="ddl-course">
            <i style={{ background: courseColor(a.course_id, c?.color) }} />
            {c?.name || '课程'}
          </span>
        </span>
      </span>
      <span className="ddl-right">
        <span className="due-chip" data-u="none">
          无截止
        </span>
      </span>
    </div>
  );
}
