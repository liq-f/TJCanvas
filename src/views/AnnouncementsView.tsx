/**
 * 通知公告：教务处「1 系统」里的通知公告（不是 Canvas 课程通知）。
 *
 * 数据来自 https://1.tongji.edu.cn/api/commonservice/workbenchMsg/queryAllWorkbenchMsg，
 * 标题 + 发布时间 + 正文（富文本 HTML）。列表按发布时间倒序，点开拉详情并清洗后渲染。
 */
import { useCallback, useEffect, useState } from 'react';
import { Megaphone, ChevronDown, RefreshCw, ExternalLink, AlertCircle, Loader2 } from 'lucide-react';
import { sanitizeHtml } from '../lib/sanitize';
import {
  jwStatus,
  loadNoticeDetail,
  loadNotices,
  loginJw,
  type JwNotice,
} from '../lib/jwClient';
import { isNative } from '../lib/platform';
import { tjAuth } from '../lib/tjAuth';

function fmtTime(s: string): string {
  if (!s) return '';
  const d = new Date(s.replace(/-/g, '/').replace(/\.\d+$/, ''));
  if (Number.isNaN(d.getTime())) return s.slice(0, 10);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  if (sameDay) return `今天 ${hm}`;
  const sameYear = d.getFullYear() === now.getFullYear();
  const md = `${d.getMonth() + 1}月${d.getDate()}日`;
  return sameYear ? `${md} ${hm}` : `${d.getFullYear()}年${md}`;
}

export default function AnnouncementsView() {
  const [list, setList] = useState<JwNotice[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [open, setOpen] = useState<number | null>(null);
  const [detail, setDetail] = useState<JwNotice | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [hasSession, setHasSession] = useState<boolean | null>(null);
  const [connecting, setConnecting] = useState(false);
  const native = isNative();

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError('');
    try {
      const st = await jwStatus();
      setHasSession(st.token);
      if (!st.token) {
        setList([]);
        return;
      }
      const r = await loadNotices(1, 30);
      setList(r.list);
      setTotal(r.total);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function connect() {
    setConnecting(true);
    setError('');
    try {
      await loginJw();
      setHasSession(true);
      await load(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setConnecting(false);
    }
  }

  async function toggle(n: JwNotice) {
    if (open === n.id) {
      setOpen(null);
      return;
    }
    setOpen(n.id);
    setDetail(null);
    setDetailLoading(true);
    try {
      setDetail(await loadNoticeDetail(n.id));
    } catch {
      setDetail(null);
    } finally {
      setDetailLoading(false);
    }
  }

  async function openInJw() {
    const url = 'https://1.tongji.edu.cn/';
    if (isNative()) await tjAuth.openWeb({ url, title: '通知公告' });
    else window.open(url, '_blank', 'noopener');
  }

  if (hasSession === false) {
    return (
      <div className="empty card" style={{ marginTop: 10 }}>
        <AlertCircle size={26} />
        <div>还没有连接教务处</div>
        <div className="subtle" style={{ fontSize: 12, maxWidth: 420, textAlign: 'center' }}>
          通知公告来自 1.tongji.edu.cn，需要单独授权一次。
          {native ? '点下面按钮会打开统一身份认证。' : '点下面按钮会弹出浏览器窗口，登录完成后自动关闭。'}
        </div>
        {error && (
          <div className="subtle" style={{ fontSize: 12, color: 'var(--danger)' }}>
            {error}
          </div>
        )}
        <button
          className="btn btn-sm"
          data-variant="primary"
          onClick={() => void connect()}
          disabled={connecting}
        >
          {connecting ? <Loader2 size={13} className="spin" /> : <RefreshCw size={13} />}
          {connecting ? '等待登录…' : '登录教务处'}
        </button>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="empty card" style={{ marginTop: 20 }}>
        <RefreshCw size={22} className="spin" />
        <div>正在读取教务处的通知…</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="empty card" style={{ marginTop: 20 }}>
        <Megaphone size={26} />
        <div>没读到通知公告</div>
        <div className="subtle" style={{ fontSize: 12, textAlign: 'center' }}>
          {error}
        </div>
        <button className="btn btn-ghost" onClick={() => void load()}>
          重试
        </button>
      </div>
    );
  }

  if (list.length === 0) {
    return (
      <div className="empty card" style={{ marginTop: 20 }}>
        <Megaphone size={26} />
        <div>暂时没有通知公告</div>
        <div className="subtle" style={{ fontSize: 12 }}>
          教务处发布后会出现在这里
        </div>
      </div>
    );
  }

  return (
    <div className="fade-in">
      <div className="ann-bar">
        <div className="ann-filter">
          <button data-on onClick={openInJw}>
            <Megaphone size={12} />
            教务处通知公告
            <span className="ann-n">{total}</span>
          </button>
          <button onClick={() => void load(true)} title="刷新">
            <RefreshCw size={12} />
            刷新
          </button>
        </div>
      </div>

      <div className="ann-list">
        {list.map((n) => {
          const expanded = open === n.id;
          return (
            <div className="ann-card" key={n.id}>
              <button
                className="ann-card-head"
                onClick={() => void toggle(n)}
                data-open={expanded}
              >
                <span className="ann-dot" data-unread={!n.read} />
                <span className="ann-card-body">
                  <span className="ann-card-title">
                    {n.top && <span className="ann-top">置顶</span>}
                    {n.title}
                  </span>
                  <span className="ann-card-meta">
                    {n.author || '教务处'}
                    <span className="sep" />
                    {fmtTime(n.publishTime)}
                  </span>
                </span>
                <ChevronDown size={15} className="ann-chev" data-open={expanded} />
              </button>
              {expanded && (
                <div className="ann-card-full">
                  {detailLoading ? (
                    <p className="subtle">正在加载正文…</p>
                  ) : detail?.content ? (
                    <div
                      className="ann-html"
                      dangerouslySetInnerHTML={{ __html: sanitizeHtml(detail.content) }}
                    />
                  ) : (
                    <p className="subtle">这条通知没有正文，去 1 系统里看吧。</p>
                  )}
                  <button className="link-btn" onClick={() => void openInJw()}>
                    在教务处打开 <ExternalLink size={12} />
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
