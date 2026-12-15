import { useEffect, useMemo, useState } from 'react';
import {
  ExternalLink,
  X,
  FileText,
  CalendarClock,
  Award,
  BookOpen,
  Loader2,
  Paperclip,
  Maximize2,
} from 'lucide-react';
import type { Assignment, Course, Dashboard } from '../lib/api';
import { DueChip } from '../components/Ddl';
import { courseColor, fmtDay, fmtTime, humanize, isDone, isSubmissionUnknown, msLeft, relTime, splitCourseName, submitState, SUBMIT_LABEL } from '../lib/format';
import { htmlToText, sanitizeHtml } from '../lib/sanitize';
import { isNative } from '../lib/platform';
import { tjAuth } from '../lib/tjAuth';
import { inlineImages } from '../lib/asset';

export default function AssignmentModal({
  assignment,
  dash,
  onClose,
}: {
  /** 直接拿作业对象：课程详情页的作业来自 /api/course/:id，不一定在 dashboard 里 */
  assignment: Assignment;
  dash: Dashboard;
  onClose: () => void;
}) {
  const a = assignment;
  const courseId = String(a.course_id);
  const c: Course | undefined = dash.courses.find((x) => String(x.id) === courseId);
  const color = courseColor(courseId, c?.color);
  const d = a.due_at ? new Date(a.due_at) : null;
  const nm = splitCourseName(c?.name, c?.course_code);

  const [zoom, setZoom] = useState<string | null>(null);
  const [opening, setOpening] = useState(false);
  const [body, setBody] = useState('');
  const [imgLoading, setImgLoading] = useState(false);

  const clean = useMemo(() => sanitizeHtml(a.description || ''), [a.description]);
  const plain = useMemo(() => htmlToText(a.description || ''), [a.description]);
  const hasBody = Boolean(clean);

  // 正文里的图片需要登录态：桌面端走后端代理，App 内用原生请求取回再转 data URL
  useEffect(() => {
    let alive = true;
    if (!clean) {
      setBody('');
      return;
    }
    if (!/<img/i.test(clean)) {
      setBody(clean);
      return;
    }
    setImgLoading(true);
    void inlineImages(clean)
      .then((h) => {
        if (alive) setBody(h);
      })
      .finally(() => {
        if (alive) setImgLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [clean]);

  // 正文里的图片点一下放大（React 合成事件，顺手拦住冒泡，免得把弹窗关掉）
  function onBodyClick(e: React.MouseEvent<HTMLDivElement>) {
    const t = e.target as HTMLElement;
    if (t.tagName !== 'IMG') return;
    const src = t.getAttribute('src') || '';
    if (!src || t.getAttribute('data-broken')) return;
    e.preventDefault();
    e.stopPropagation();
    setZoom(src);
  }

  /** 附件类正文（只有 PDF/Word 链接）直接调起打开 */
  async function openAttachment(href: string) {
    if (!href) return;
    if (isNative()) {
      setOpening(true);
      try {
        await tjAuth.openWeb({ url: href, title: '作业附件' });
      } finally {
        setOpening(false);
      }
      return;
    }
    window.open(href, '_blank', 'noopener');
  }

  const attachments = useMemo(() => {
    if (!a.description) return [];
    const out: { href: string; label: string }[] = [];
    const re = /<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
    let m: RegExpExecArray | null;
    while ((m = re.exec(a.description))) {
      const href = m[1];
      const label = htmlToText(m[2]) || '附件';
      if (/\/files\/\d+/.test(href) || /\.(pdf|docx?|pptx?|xlsx?|zip|rar|png|jpe?g)$/i.test(label)) {
        out.push({ href, label });
      }
    }
    return out.slice(0, 6);
  }, [a.description]);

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
              {nm.name}
              {nm.code ? ` ${nm.code}` : ''}
              {c?.teacher ? ` · ${c.teacher}` : ''}
            </div>
            <h2 className="modal-title" style={{ fontSize: 21 }}>
              {a.name}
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
            margin: '18px 0 14px',
          }}
        >
          <Info icon={<CalendarClock size={13} />} label="截止时间">
            {d ? (
              <>
                {fmtDay(d)} {fmtTime(d)}
                {!isDone(a) && !isSubmissionUnknown(a) && msLeft(a.due_at) !== null && (
                  <span className="subtle" style={{ marginLeft: 6, fontSize: 11 }}>
                    {msLeft(a.due_at)! < 0 ? '已逾期' : `剩 ${humanize(msLeft(a.due_at)!)}`}
                  </span>
                )}
              </>
            ) : (
              '无截止'
            )}
          </Info>
          <Info icon={<Award size={13} />} label="满分">
            {a.points_possible ?? '—'}
          </Info>
          <Info icon={<FileText size={13} />} label="提交方式">
            {a.submission_types?.includes('online_upload')
              ? '文件上传'
              : a.submission_types?.includes('online_text_entry')
              ? '在线文本'
              : a.submission_types?.includes('online_quiz')
              ? '在线测验'
              : '未指定'}
          </Info>
          <Info icon={<BookOpen size={13} />} label="状态">
            {SUBMIT_LABEL[submitState(a)]}
          </Info>
        </div>

        {a.submission?.score != null && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
            <span className="pill" data-tone="ok">
              得分 {a.submission.score}
            </span>
          </div>
        )}

        <div className="assign-body-wrap">
          <div className="assign-body-head">
            <FileText size={13} />
            <span>作业内容</span>
            {hasBody && plain.length > 0 && (
              <span className="subtle" style={{ marginLeft: 'auto', fontSize: 11 }}>
                {plain.length} 字
              </span>
            )}
          </div>

          {hasBody ? (
            <>
              {imgLoading && (
                <div className="assign-loading">
                  <Loader2 size={13} className="spin" /> 正在加载正文里的图片…
                </div>
              )}
              <div
                id="assign-body"
                className="assign-body"
                onClick={onBodyClick}
                // 已过 sanitizeHtml 白名单清洗：只保留排版标签和 href/src
                dangerouslySetInnerHTML={{ __html: body }}
              />
            </>
          ) : (
            <div className="assign-empty">
              <FileText size={18} />
              <div>这门作业没有写说明，直接去 Canvas 里看题目吧。</div>
            </div>
          )}

          {attachments.length > 0 && (
            <div className="assign-files">
              {attachments.map((f) => (
                <button key={f.href} className="assign-file" onClick={() => void openAttachment(f.href)}>
                  {opening ? <Loader2 size={13} className="spin" /> : <Paperclip size={13} />}
                  <span className="assign-file-name">{f.label}</span>
                  <ExternalLink size={11} />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="modal-actions">
          <button className="btn" data-variant="ghost" onClick={onClose}>
            关闭
          </button>
          <a
            className="btn"
            data-variant="primary"
            href={
              a.html_url && a.html_url !== '#'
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

      {zoom && (
        <div
          className="img-zoom"
          onClick={(e) => {
            // 别让点击冒泡到遮罩层，否则会连作业弹窗一起关掉
            e.stopPropagation();
            setZoom(null);
          }}
        >
          <img src={zoom} alt="作业图片" />
          <button
            className="img-zoom-close"
            onClick={(e) => {
              e.stopPropagation();
              setZoom(null);
            }}
            aria-label="关闭"
          >
            <X size={16} />
          </button>
          <div className="img-zoom-tip">
            <Maximize2 size={12} /> 点击任意处关闭
          </div>
        </div>
      )}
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
          fontWeight: 600,
          color: 'var(--ink-3)',
          letterSpacing: '0.02em',
          marginBottom: 3,
        }}
      >
        {icon}
        {label}
      </div>
      <div style={{ fontSize: 13, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
        {children}
      </div>
    </div>
  );
}
