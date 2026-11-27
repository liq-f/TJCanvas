import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CalendarDays,
  FileText,
  FolderOpen,
  Megaphone,
  Video,
  ExternalLink,
  Loader2,
  User,
  Hash,
} from 'lucide-react';
import type { Announcement, Assignment, Course, Dashboard } from '../lib/api';
import { api } from '../lib/api';
import { DdlGroups } from '../components/Ddl';
import { courseColor, fmtBytes, fmtDay, fmtTime, relTime } from '../lib/format';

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
  { key: 'ann', label: '通知', icon: Megaphone },
  { key: 'files', label: '文件', icon: FolderOpen },
  { key: 'replay', label: '录课回看', icon: Video },
] as const;

export default function CourseDetailView({
  courseId,
  dash,
  onBack,
}: {
  courseId: string;
  dash: Dashboard;
  onBack: () => void;
}) {
  const [tab, setTab] = useState<(typeof TABS)[number]['key']>('ddl');
  const [detail, setDetail] = useState<Detail | null>(null);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(true);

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
        <div className="detail-code">{c.course_code}</div>
        <h1 className="detail-title">{c.name}</h1>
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
          {c.term && <span>{c.term}</span>}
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
        <DdlGroups assignments={data.assignments} courses={dash.courses} />
      )}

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
