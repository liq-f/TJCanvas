import { ExternalLink, X, FileText, CalendarClock, Award, BookOpen } from 'lucide-react';
import type { Dashboard } from '../lib/api';
import { DueChip } from '../components/Ddl';
import { courseColor, fmtDay, fmtTime, isDone, relTime } from '../lib/format';

export default function AssignmentModal({
  courseId,
  name,
  dash,
  onClose,
}: {
  courseId: string;
  name: string;
  dash: Dashboard;
  onClose: () => void;
}) {
  const a = dash.assignments.find(
    (x) => String(x.course_id) === String(courseId) && x.name === name
  );
  const c = dash.courses.find((x) => String(x.id) === String(courseId));
  const color = courseColor(courseId, c?.color);
  const d = a?.due_at ? new Date(a.due_at) : null;

  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal" data-wide="true" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 7,
                fontSize: 11.5,
                fontWeight: 650,
                color: 'var(--ink-3)',
                marginBottom: 6,
              }}
            >
              <span style={{ width: 7, height: 7, borderRadius: 2, background: color }} />
              {c?.name || '课程'}
              {c?.teacher ? ` · ${c.teacher}` : ''}
            </div>
            <h2 className="modal-title" style={{ fontSize: 21 }}>
              {name}
            </h2>
          </div>
          <button className="icon-btn" onClick={onClose} style={{ width: 30, height: 30, flex: 'none' }}>
            <X size={14} />
          </button>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
            gap: 10,
            margin: '18px 0',
          }}
        >
          <Info icon={<CalendarClock size={13} />} label="截止时间">
            {d ? `${fmtDay(d)} ${fmtTime(d)}` : '无截止'}
          </Info>
          <Info icon={<Award size={13} />} label="满分">
            {a?.points_possible ?? '—'}
          </Info>
          <Info icon={<FileText size={13} />} label="提交方式">
            {a?.submission_types?.includes('online_upload')
              ? '文件上传'
              : a?.submission_types?.includes('online_text_entry')
              ? '在线文本'
              : a?.submission_types?.includes('online_quiz')
              ? '在线测验'
              : '未指定'}
          </Info>
          <Info icon={<BookOpen size={13} />} label="状态">
            {a && isDone(a) ? '已提交' : '待提交'}
          </Info>
        </div>

        {a && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
            <DueChip due={a.due_at} />
            {a.submission?.score != null && (
              <span className="pill" data-tone="ok">
                得分 {a.submission.score}
              </span>
            )}
          </div>
        )}

        <div
          style={{
            padding: '14px 16px',
            borderRadius: 'var(--radius-sm)',
            background: 'var(--surface-2)',
            border: '1px solid var(--line-soft)',
            fontSize: 12.5,
            lineHeight: 1.75,
            color: 'var(--ink-2)',
            whiteSpace: 'pre-wrap',
            maxHeight: 220,
            overflowY: 'auto',
          }}
        >
          {a?.description
            ? a.description.replace(/<[^>]+>/g, '').trim()
            : '这门作业没有额外说明。'}
        </div>

        <div className="modal-actions">
          <button className="btn" data-variant="ghost" onClick={onClose}>
            关闭
          </button>
          <a
            className="btn"
            data-variant="primary"
            href={
              a?.html_url && a.html_url !== '#'
                ? a.html_url
                : `https://canvas.tongji.edu.cn/courses/${courseId}/assignments`
            }
            target="_blank"
            rel="noreferrer"
          >
            在 Canvas 打开 <ExternalLink size={13} />
          </a>
        </div>

        <div className="subtle" style={{ marginTop: 12, fontSize: 11, textAlign: 'right' }}>
          数据更新于 {relTime(new Date(dash.generated_at).toISOString())}
        </div>
      </div>
    </div>
  );
}

function Info({
  icon,
  label,
  children,
}: {
  icon: React.ReactNode;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div
      style={{
        padding: '10px 12px',
        borderRadius: 'var(--radius-sm)',
        border: '1px solid var(--line)',
        background: 'var(--surface)',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 5,
          fontSize: 10.5,
          fontWeight: 650,
          color: 'var(--ink-3)',
          letterSpacing: '0.03em',
          marginBottom: 3,
        }}
      >
        {icon}
        {label}
      </div>
      <div style={{ fontSize: 13, fontWeight: 600 }}>{children}</div>
    </div>
  );
}
