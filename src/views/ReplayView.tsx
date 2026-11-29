import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  ExternalLink,
  RefreshCw,
  ShieldAlert,
  Loader2,
  MonitorPlay,
  BookOpen,
  X,
} from 'lucide-react';
import type { Dashboard } from '../lib/api';
import { api } from '../lib/api';
import { isNative } from '../lib/platform';
import { tjAuth } from '../lib/tjAuth';
import { fmtDay, fmtTime } from '../lib/format';

/**
 * App 内直接用自带的 WebView 打开（WebShellActivity）。
 * 它与登录用的隐藏 WebView 共用 CookieManager，所以打开时已经带着
 * look / canvas / 1.tongji 的会话，不用再输一次密码；
 * 会话过期落到 IAM 时，原生侧会用保险箱里的凭据自动填表。
 * 桌面端没有原生插件，退回新标签页。
 */
async function openReplay(target: string) {
  if (isNative()) {
    await tjAuth.openWeb({ url: target, title: '录课回看' });
    return;
  }
  window.open(target, '_blank', 'noopener');
}

/** 只在本次运行里自动打开一次，用户返回后不会又被弹走 */
let autoOpenedOnce = false;

const FALLBACK_URL =
  'https://look.tongji.edu.cn/education/?tenant_code=222#/home?menu_code=C-wdkc,-1';

export default function ReplayView({ dash }: { dash: Dashboard | null }) {
  const native = isNative();
  const [url, setUrl] = useState(FALLBACK_URL);
  /** 原生端：本次 App 运行中是否已经自动打开过一次 */
  const [autoOpened, setAutoOpened] = useState(autoOpenedOnce);
  const [note, setNote] = useState('');
  const [nonce, setNonce] = useState(0);
  const [frameKey, setFrameKey] = useState(0);
  const [loaded, setLoaded] = useState(false);
  /** 跨域 iframe 无法探测内容，用超时兜底提示「可能空白」 */
  const [stalled, setStalled] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    api
      .replay()
      .then((r) => {
        setUrl(r.url || FALLBACK_URL);
        setNote(r.note || '');
      })
      .catch(() => {});
  }, []);

  // 跨域 iframe 读不到内容，onLoad 也会照常触发；因此用纯计时兜底，
  // 提示做成不遮挡画面的小卡片，正常工作时可忽略。
  useEffect(() => {
    setStalled(false);
    setDismissed(false);
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setStalled(true), 6000);
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, [frameKey, nonce]);

  const reload = () => {
    setLoaded(false);
    setFrameKey((k) => k + 1);
  };

  // 原生端进入这个页面就直接把录课平台推到前台。
  // 之前的实现只放了一个按钮，点「录课回看」看着像没反应，所以改成自动打开。
  useEffect(() => {
    if (!native || autoOpened) return;
    const t = window.setTimeout(() => {
      autoOpenedOnce = true;
      setAutoOpened(true);
      void openReplay(url);
    }, 260);
    return () => window.clearTimeout(t);
  }, [native, url, autoOpened]);

  const lessons = useMemo(() => dash?.replay || [], [dash]);

  return (
    <div className="fade-in">
      <div className="topbar" style={{ marginBottom: 16 }}>
        <div>
          <h1 className="greet" style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <MonitorPlay size={24} style={{ color: 'var(--accent)' }} />
            录课回看
          </h1>
          <div className="subtle">
            智慧教学媒体资源管理平台 · look.tongji.edu.cn · 需统一身份认证
          </div>
        </div>
        <div className="topbar-actions">
          <button className="icon-btn" onClick={reload} title="重新加载">
            <RefreshCw size={15} />
          </button>
          <button
            className="btn btn-sm"
            data-variant="ghost"
            onClick={() => void openReplay(url)}
          >
            <ExternalLink size={13} /> 打开播放器
          </button>
        </div>
      </div>

      <div className="replay-wrap">
        {native ? (
          <div className="frame-card" style={{ justifyContent: 'center', padding: 0 }}>
            <div className="native-launch">
              <div className="native-launch-icon">
                <MonitorPlay size={26} />
              </div>
              <h3>{autoOpened ? '录课平台已打开' : '正在打开录课平台…'}</h3>
              <p>
                会在 App 内直接进入 look.tongji.edu.cn，带着你已经登录的会话，
                不需要再输一次密码；会话过期时会自动用保存的学号密码重新登录。
                看完按左上角返回即可回到这里。
              </p>
              <button
                className="btn"
                data-variant="primary"
                onClick={() => void openReplay(url)}
              >
                <MonitorPlay size={14} /> 打开录课平台
              </button>
              <div className="native-launch-url">{url}</div>
            </div>
          </div>
        ) : (
        <div className="frame-card">
          <div className="frame-bar">
            <span
              style={{
                width: 8,
                height: 8,
                borderRadius: 4,
                background: loaded ? 'var(--ok)' : 'var(--warn)',
                flex: 'none',
              }}
            />
            <span className="frame-url">{url}</span>
            <button className="icon-btn" style={{ width: 26, height: 26 }} onClick={() => setNonce((n) => n + 1)} title="刷新">
              <RefreshCw size={12} />
            </button>
          </div>
          <div style={{ position: 'relative', flex: 1, minHeight: 0 }}>
            <iframe
              key={`${frameKey}-${nonce}`}
              src={url}
              title="录课回看"
              onLoad={() => setLoaded(true)}
              allow="fullscreen; autoplay; encrypted-media; picture-in-picture"
              referrerPolicy="no-referrer-when-downgrade"
              sandbox="allow-same-origin allow-scripts allow-forms allow-popups allow-downloads allow-modals"
            />
            {stalled && !dismissed && (
              <div className="frame-tip">
                <button
                  className="frame-tip-close"
                  onClick={() => setDismissed(true)}
                  title="关闭提示"
                >
                  <X size={12} />
                </button>
                <div className="frame-tip-title">
                  <ShieldAlert size={13} /> 需要登录
                </div>
                <p className="frame-tip-text">
                  窗口里出现登录页时，直接在里面登录即可。若一直空白，多半是浏览器拦了第三方
                  Cookie，用「浏览器打开」更稳妥。
                </p>
                <div className="frame-tip-actions">
                  <button
                    className="btn btn-sm"
                    data-variant="primary"
                    onClick={() => void openReplay(url)}
                  >
                    <ExternalLink size={12} /> 打开播放器
                  </button>
                  <button className="btn btn-sm" data-variant="ghost" onClick={reload}>
                    <RefreshCw size={12} /> 重试
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="card side-card">
            <div className="side-head">
              <div className="side-title">
                <ShieldAlert size={13} /> 使用说明
              </div>
            </div>
            <p
              className="subtle"
              style={{ margin: 0, fontSize: 11.5, lineHeight: 1.75 }}
            >
              {note || '录课回看在智慧教学平台，需要同济统一身份认证。'}
            </p>
            <ul
              className="subtle"
              style={{
                margin: '10px 0 0',
                paddingLeft: 16,
                fontSize: 11.5,
                lineHeight: 1.85,
              }}
            >
              <li>App 内会带着你已登录的会话直接进入，通常不用再输密码</li>
              <li>若窗口提示未登录，会自动用保存的学号密码登录一次</li>
              <li>视频清晰度取决于教师端录制设置</li>
            </ul>
          </div>

          <div className="card side-card">
            <div className="side-head">
              <div className="side-title">
                <BookOpen size={13} /> 最近课次
              </div>
              <span className="subtle" style={{ fontSize: 11 }}>
                {lessons.length ? `${lessons.length} 讲` : '登录后同步'}
              </span>
            </div>
            {lessons.length === 0 && (
              <div className="empty" style={{ padding: '22px 0' }}>
                <Loader2 size={20} style={{ opacity: 0.5 }} />
                <div style={{ fontSize: 11.5 }}>
                  课次列表需要接入 look 平台账号后才能同步，
                  <br />
                  当前可直接在上方窗口中检索。
                </div>
              </div>
            )}
            {lessons.map((l) => (
              <button
                key={l.id}
                className="lesson-item"
                onClick={() => setFrameKey((k) => k + 1)}
              >
                <span className="lesson-thumb">
                  <Play size={13} fill="currentColor" />
                  {l.watched > 0 && (
                    <span className="pbar" style={{ width: `${Math.min(100, l.watched * 100)}%` }} />
                  )}
                </span>
                <span className="lesson-info">
                  <span className="lesson-title">{l.title}</span>
                  <span className="lesson-meta">
                    {l.course} · {fmtDay(new Date(l.date))} {fmtTime(new Date(l.date))} ·{' '}
                    {l.minutes} 分钟
                  </span>
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
