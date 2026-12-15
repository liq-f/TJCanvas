import { useMemo } from 'react';
import { Clock, AlertTriangle, Check, HelpCircle } from 'lucide-react';
import type { Assignment, Course } from '../lib/api';
import {
  courseColor,
  fmtDateTime,
  humanize,
  isDone,
  isSubmissionUnknown,
  msLeft,
  urgency,
  urgencyLabel,
  hexAlpha,
  splitCourseName,
} from '../lib/format';

export function DueChip({
  due,
  done,
  graded,
  unknown,
  types,
}: {
  due: string | null;
  done?: boolean;
  /** 已批改。和「已提交」是两种状态：批改完说明这条已经彻底结束了 */
  graded?: boolean;
  unknown?: boolean;
  /** submission_types，用来识别「不需要提交」的作业（公告栏、无需提交） */
  types?: string[];
}) {
  const u = urgency(due);
  const ms = msLeft(due);
  // 取数失败时不许猜：既不说「已提交」也不说「逾期」。
  // 逾期和剩余时间都是基于「你还没交」推出来的，状态未知时这些结论都不成立。
  if (unknown) {
    return (
      <span className="due-chip" data-u="none">
        <HelpCircle size={11} /> 状态未知
      </span>
    );
  }
  if (done) {
    // 批改过的作业不该和「交了还没批」混为一谈：前者彻底结束，
    // 后者可能还要等成绩、可能被打回重交。
    return (
      <span className="due-chip" data-u="done">
        <Check size={11} /> {graded ? '已批改' : '已提交'}
      </span>
    );
  }
  // 有些作业压根不用交（not_graded / none），别催人交
  if (types && types.length && types.every((t) => t === 'none' || t === 'not_graded')) {
    return (
      <span className="due-chip" data-u="none">
        无需提交
      </span>
    );
  }
  // 没截止日期 ≠ 没事发生。之前这里写「无截止」，把「未提交」这个更重要的
  // 信息盖掉了——光学那五条没设截止的作业全都交不了，界面上却只显示「无截止」。
  if (ms === null) {
    return (
      <span className="due-chip" data-u="overdue">
        <AlertTriangle size={11} /> 未提交
      </span>
    );
  }
  if (ms < 0) {
    return (
      <span className="due-chip" data-u="overdue">
        <AlertTriangle size={11} /> 逾期 {humanize(ms)}
      </span>
    );
  }
  if (ms < 86400_000) {
    return (
      <span className="due-chip" data-u="critical">
        <Clock size={11} /> 剩 {humanize(ms)}
      </span>
    );
  }
  return (
    <span className="due-chip" data-u={u}>
      剩 {humanize(ms)}
    </span>
  );
}

export function DdlItem({
  a,
  course,
  onClick,
}: {
  a: Assignment;
  course?: Course;
  onClick?: () => void;
}) {
  const color = courseColor(a.course_id, course?.color);
  const done = isDone(a);
  return (
    <button className="ddl-item" onClick={onClick} data-done={done}>
      <span className="ddl-accent" style={{ ['--c' as string]: color }} />
      <span className="ddl-body">
        <span className="ddl-name">{a.name}</span>
        <span className="ddl-meta">
          <span className="ddl-course">
            <i style={{ background: color }} />
            {course ? splitCourseName(course.name, course.course_code).name : `课程 ${a.course_id}`}
          </span>
          {typeof a.points_possible === 'number' && a.points_possible > 0 && (
            <>
              <span className="sep" />
              <span>{a.points_possible} 分</span>
            </>
          )}
          {done && a.submission?.score !== null && a.submission?.score !== undefined && (
            <>
              <span className="sep" />
              <span style={{ color: 'var(--ok)', fontWeight: 650 }}>
                得 {Number(a.submission.score)}
              </span>
            </>
          )}
        </span>
      </span>
      <span className="ddl-right">
        <span
          className="subtle"
          style={{ fontSize: 11.5, fontVariantNumeric: 'tabular-nums', minWidth: 78, textAlign: 'right' }}
        >
          {fmtDateTime(a.due_at)}
        </span>
        <DueChip
          due={a.due_at}
          done={done}
          graded={a.submission?.workflow_state === 'graded'}
          unknown={isSubmissionUnknown(a)}
          types={a.submission_types}
        />
      </span>
    </button>
  );
}

/** 按天分组的 DDL 列表 */
export function DdlGroups({
  assignments,
  courses,
  onPick,
  hideDone,
}: {
  assignments: Assignment[];
  courses: Course[];
  onPick?: (a: Assignment) => void;
  hideDone?: boolean;
}) {
  const courseMap = useMemo(() => {
    const m = new Map<string, Course>();
    courses.forEach((c) => m.set(String(c.id), c));
    return m;
  }, [courses]);

  const groups = useMemo(() => {
    const list = assignments
      .filter((a) => (hideDone ? !isDone(a) : true))
      .sort((a, b) => {
        const da = a.due_at ? new Date(a.due_at).getTime() : Infinity;
        const db = b.due_at ? new Date(b.due_at).getTime() : Infinity;
        return da - db;
      });

    const map = new Map<string, Assignment[]>();
    for (const a of list) {
      const key = a.due_at
        ? new Date(a.due_at).toDateString()
        : 'none';
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(a);
    }
    return [...map.entries()];
  }, [assignments, hideDone]);

  return (
    <div>
      {groups.map(([key, items]) => {
        const d = key === 'none' ? null : new Date(key);
        const u = items.some((i) => urgency(i.due_at) === 'overdue')
          ? 'danger'
          : items.some((i) => urgency(i.due_at) === 'critical')
          ? 'danger'
          : items.some((i) => urgency(i.due_at) === 'soon')
          ? 'warn'
          : undefined;

        const dayName = d
          ? (() => {
              const now = new Date();
              const s = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
              const diff = Math.round((s(d) - s(now)) / 86400_000);
              if (diff === 0) return '今天';
              if (diff === 1) return '明天';
              if (diff === 2) return '后天';
              if (diff === -1) return '昨天';
              return ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d.getDay()];
            })()
          : '无截止日期';

        return (
          <div className="ddl-group" key={key}>
            <div className="ddl-day" data-tone={u}>
              <span className="ddl-day-name">{dayName}</span>
              {d && (
                <span className="ddl-day-date">
                  {d.getMonth() + 1}/{d.getDate()}
                </span>
              )}
              <span className="ddl-day-line" />
              <span className="ddl-day-date">{items.length} 项</span>
            </div>
            <div className="ddl-list">
              {items.map((a) => (
                <DdlItem
                  key={a.id}
                  a={a}
                  course={courseMap.get(String(a.course_id))}
                  onClick={() => onPick?.(a)}
                />
              ))}
            </div>
          </div>
        );
      })}
      {groups.length === 0 && (
        <div className="empty">
          <Check size={26} />
          <div>全部完成，喘口气吧。</div>
        </div>
      )}
    </div>
  );
}

export { hexAlpha };
