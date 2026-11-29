/**
 * 通知公告：把各门课的 Canvas 通知汇总成一条时间线。
 *
 * 之前这里放的是日历，但 DDL 在首页和「全部截止」里已经能看到，
 * 日历反而重复；通知是真正会漏看的东西（调课、考试范围、材料更新），
 * 所以换成一屏能扫完的通知流：按课程筛选、点开看全文。
 */
import { useMemo, useState } from 'react';
import { Megaphone, ChevronDown, Filter, ExternalLink } from 'lucide-react';
import type { Announcement, Dashboard } from '../lib/api';
import { courseColor, relTime, splitCourseName } from '../lib/format';
import { isNative } from '../lib/platform';
import { tjAuth } from '../lib/tjAuth';

export default function AnnouncementsView({ dash }: { dash: Dashboard }) {
  const [course, setCourse] = useState<string>('all');
  const [open, setOpen] = useState<number | null>(null);

  const courseMap = useMemo(() => {
    const m = new Map<string, (typeof dash.courses)[number]>();
    dash.courses.forEach((c) => m.set(String(c.id), c));
    return m;
  }, [dash.courses]);

  /** 只列出真的发过通知的课程，避免筛选条里一堆 0 条 */
  const coursesWithAnn = useMemo(() => {
    const ids = new Set(dash.announcements.map((a) => String(a.course_id)));
    return dash.courses.filter((c) => ids.has(String(c.id)));
  }, [dash.announcements, dash.courses]);

  const list = useMemo(() => {
    const arr = dash.announcements
      .filter((a) => course === 'all' || String(a.course_id) === course)
      .sort((a, b) => new Date(b.posted_at).getTime() - new Date(a.posted_at).getTime());
    return arr;
  }, [dash.announcements, course]);

  async function openInCanvas(n: Announcement) {
    const c = courseMap.get(String(n.course_id));
    if (!c) return;
    const url = `https://canvas.tongji.edu.cn/courses/${c.id}/discussion_topics`;
    if (isNative()) await tjAuth.openWeb({ url, title: '课程通知' });
    else window.open(url, '_blank', 'noopener');
  }

  if (dash.announcements.length === 0) {
    return (
      <div className="empty card" style={{ marginTop: 20 }}>
        <Megaphone size={26} />
        <div>还没有收到通知</div>
        <div className="subtle" style={{ fontSize: 12 }}>
          老师发布课程通知后会出现在这里
        </div>
      </div>
    );
  }

  return (
    <div className="fade-in">
      <div className="ann-bar">
        <div className="ann-filter">
          <Filter size={12} />
          <button data-on={course === 'all'} onClick={() => setCourse('all')}>
            全部 <span className="ann-n">{dash.announcements.length}</span>
          </button>
          {coursesWithAnn.map((c) => {
            const n = dash.announcements.filter((a) => String(a.course_id) === String(c.id)).length;
            return (
              <button
                key={c.id}
                data-on={course === String(c.id)}
                onClick={() => setCourse(String(c.id))}
              >
                <i style={{ background: courseColor(c.id, c.color) }} />
                {splitCourseName(c.name, c.course_code).name}
                <span className="ann-n">{n}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="ann-list">
        {list.map((n) => {
          const c = courseMap.get(String(n.course_id));
          const color = courseColor(n.course_id, c?.color);
          const expanded = open === n.id;
          return (
            <div className="ann-card" key={n.id} style={{ ['--c' as string]: color }}>
              <button
                className="ann-card-head"
                onClick={() => setOpen(expanded ? null : n.id)}
                data-open={expanded}
              >
                <span className="ann-dot" />
                <span className="ann-card-body">
                  <span className="ann-card-title">{n.title}</span>
                  <span className="ann-card-meta">
                    {c ? splitCourseName(c.name, c.course_code).name : `课程 ${n.course_id}`}
                    <span className="sep" />
                    {n.author || '教师'}
                    <span className="sep" />
                    {relTime(n.posted_at)}
                  </span>
                  {!expanded && <span className="ann-card-excerpt">{n.message}</span>}
                </span>
                <ChevronDown size={15} className="ann-chev" data-open={expanded} />
              </button>
              {expanded && (
                <div className="ann-card-full">
                  <p>{n.message}</p>
                  {c && (
                    <button className="link-btn" onClick={() => void openInCanvas(n)}>
                      在 Canvas 中查看 <ExternalLink size={12} />
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
