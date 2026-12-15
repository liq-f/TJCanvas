/**
 * 两周任务板：按「周」铺开的任务日历（替代原来的柱状图）。
 *
 * 参考日历 App 的周视图：一行一周、一格一天，日期下面直接列出当天要交的
 * 作业，用课程色做小色块。比柱状图更实用 —— 柱状图只知道「这天有 3 项」，
 * 这里直接看到「是哪三门课的什么作业」，点一下就能打开。
 */
import { useMemo } from 'react';
import { ArrowRight } from 'lucide-react';
import type { Assignment, Course } from '../lib/api';
import { courseColor, needsAction, splitCourseName } from '../lib/format';

const DOW = ['一', '二', '三', '四', '五', '六', '日'];

type DayCell = {
  date: Date;
  key: string;
  isToday: boolean;
  isPast: boolean;
  items: Assignment[];
};

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function dayKey(d: Date): string {
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

/** 把「今天」所在的那一周对齐到周一 */
function mondayOf(d: Date): Date {
  const s = startOfDay(d);
  const dow = (s.getDay() + 6) % 7; // 周一 = 0
  s.setDate(s.getDate() - dow);
  return s;
}

export default function WeekBoard({
  assignments,
  courses,
  onPick,
  onAll,
}: {
  assignments: Assignment[];
  courses: Course[];
  onPick: (a: Assignment) => void;
  onAll: () => void;
}) {
  const courseMap = useMemo(() => {
    const m = new Map<string, Course>();
    courses.forEach((c) => m.set(String(c.id), c));
    return m;
  }, [courses]);

  const { weeks, total } = useMemo(() => {
    const today = startOfDay(new Date());
    const first = mondayOf(today);

    // 按天归组（只保留未完成且有截止时间的）
    const byDay = new Map<string, Assignment[]>();
    for (const a of assignments) {
      if (!a.due_at || !needsAction(a)) continue;
      const d = new Date(a.due_at);
      if (Number.isNaN(d.getTime())) continue;
      const k = dayKey(d);
      const arr = byDay.get(k);
      if (arr) arr.push(a);
      else byDay.set(k, [a]);
    }

    const rows: DayCell[][] = [];
    let count = 0;
    for (let w = 0; w < 2; w++) {
      const row: DayCell[] = [];
      for (let i = 0; i < 7; i++) {
        const d = new Date(first);
        d.setDate(d.getDate() + w * 7 + i);
        const items = (byDay.get(dayKey(d)) || []).sort(
          (a, b) => new Date(a.due_at!).getTime() - new Date(b.due_at!).getTime()
        );
        count += items.length;
        row.push({
          date: d,
          key: dayKey(d),
          isToday: d.getTime() === today.getTime(),
          isPast: d.getTime() < today.getTime(),
          items,
        });
      }
      rows.push(row);
    }
    return { weeks: rows, total: count };
  }, [assignments]);

  const monthLabel = useMemo(() => {
    const a = weeks[0]?.[0]?.date;
    const b = weeks[1]?.[6]?.date;
    if (!a || !b) return '';
    if (a.getMonth() === b.getMonth()) return `${a.getMonth() + 1} 月`;
    return `${a.getMonth() + 1} – ${b.getMonth() + 1} 月`;
  }, [weeks]);

  return (
    <div className="card wb-card">
      <div className="wb-head">
        <div className="wb-title">
          未来两周 <span className="wb-month">{monthLabel}</span>
        </div>
        <button className="link-btn" onClick={onAll}>
          全部截止 <ArrowRight size={12} />
        </button>
      </div>

      {/* 手机：按天排的清单。7 列在 390px 上每格只有 44px，字全被截断，
          不如直接列成「日期 + 当天要交的东西」。 */}
      <div className="wb-list">
        {weeks.flat().filter((c) => c.items.length > 0).length === 0 ? (
          <div className="wb-list-empty">未来两周没有要交的东西</div>
        ) : (
          weeks
            .flat()
            .filter((c) => c.items.length > 0)
            .map((cell) => (
              <div className="wb-lrow" key={cell.key} data-today={cell.isToday}>
                <div className="wb-ldate">
                  <span className="wb-ldow">周{DOW[(cell.date.getDay() + 6) % 7]}</span>
                  <span className="wb-lday">
                    {cell.date.getMonth() + 1}/{cell.date.getDate()}
                  </span>
                  {cell.isToday && <i className="wb-today-dot" />}
                </div>
                <div className="wb-litems">
                  {cell.items.map((a) => {
                    const c = courseMap.get(String(a.course_id));
                    const name = c ? splitCourseName(c.name, c.course_code).name : '作业';
                    return (
                      <button
                        className="wb-litem"
                        key={a.id}
                        onClick={() => onPick(a)}
                        style={{ ['--c' as string]: courseColor(a.course_id, c?.color) }}
                      >
                        <span className="wb-chip-bar" />
                        <span className="wb-litem-text">
                          <span className="wb-litem-course">{name}</span>
                          <span className="wb-litem-name">{a.name}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
        )}
      </div>

      <div className="wb-dow-row">
        <span className="wb-dow-spacer" />
        {DOW.map((d) => (
          <span className="wb-dow" key={d}>
            {d}
          </span>
        ))}
      </div>

      {weeks.map((row, wi) => (
        <div className="wb-week" key={wi}>
          <span className="wb-week-label">第 {wi === 0 ? '本' : '下'} 周</span>
          {row.map((cell) => (
            <div
              className="wb-day"
              key={cell.key}
              data-today={cell.isToday}
              data-past={cell.isPast}
              data-empty={cell.items.length === 0}
            >
              <span className="wb-date">
                <em className="wb-dow-n">{DOW[(cell.date.getDay() + 6) % 7]}</em>
                {cell.date.getDate()}
                {cell.isToday && <i className="wb-today-dot" />}
              </span>
              <div className="wb-items">
                {cell.items.slice(0, 3).map((a) => {
                  const c = courseMap.get(String(a.course_id));
                  const name = c ? splitCourseName(c.name, c.course_code).name : '作业';
                  return (
                    <button
                      className="wb-chip"
                      key={a.id}
                      onClick={() => onPick(a)}
                      title={`${name} · ${a.name}`}
                      style={{
                        ['--c' as string]: courseColor(a.course_id, c?.color),
                      }}
                    >
                      <span className="wb-chip-bar" />
                      <span className="wb-chip-text">{a.name || name}</span>
                    </button>
                  );
                })}
                {cell.items.length > 3 && (
                  <span className="wb-more">+{cell.items.length - 3}</span>
                )}
              </div>
            </div>
          ))}
        </div>
      ))}

      <div className="wb-foot">
        {total > 0 ? (
          <>
            这两周还有 <b>{total}</b> 项要交
          </>
        ) : (
          '未来两周没有截止任务，可以先松一口气'
        )}
      </div>
    </div>
  );
}
