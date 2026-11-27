import { useEffect, useRef, useState } from 'react';
import { X, KeyRound, Globe, Loader2, CheckCircle2, ExternalLink, ShieldCheck } from 'lucide-react';
import { api } from '../lib/api';
import { isNative } from '../lib/platform';

type Mode = 'none' | 'token' | 'cookie' | 'demo';

export default function LoginModal({
  onClose,
  onDone,
  mode,
}: {
  onClose: () => void;
  onDone: () => void;
  mode: Mode;
}) {
  const native = isNative();
  const [tab, setTab] = useState<'sso' | 'token'>(native ? 'token' : 'sso');
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [status, setStatus] = useState('');
  const [phase, setPhase] = useState<'idle' | 'waiting' | 'ok'>('idle');
  const poll = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (poll.current) window.clearInterval(poll.current);
    };
  }, []);

  async function startSSO() {
    setErr('');
    setBusy(true);
    setStatus('正在启动浏览器…');
    try {
      await api.loginBrowser();
      setPhase('waiting');
      setStatus('请在弹出的浏览器窗口中完成同济统一身份认证');

      poll.current = window.setInterval(async () => {
        try {
          const st = await api.authStatus();
          setStatus(st.message || '等待登录…');
          if (st.status === 'ok') {
            setPhase('ok');
            if (poll.current) window.clearInterval(poll.current);
            setTimeout(onDone, 700);
          } else if (st.status === 'timeout' || st.status === 'error') {
            setErr(st.message || '登录失败');
            setPhase('idle');
            setBusy(false);
            if (poll.current) window.clearInterval(poll.current);
          }
        } catch {
          /* ignore transient */
        }
      }, 1500);
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  async function submitToken() {
    if (!token.trim()) return;
    setErr('');
    setBusy(true);
    try {
      await api.loginToken(token.trim());
      setPhase('ok');
      setTimeout(onDone, 500);
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
          <div style={{ flex: 1 }}>
            <h2 className="modal-title">连接你的同济 Canvas</h2>
            <p className="modal-sub">
              登录后，作业 DDL、课程、成绩会从 canvas.tongji.edu.cn 实时同步到本机。
              凭据只保存在本地。
            </p>
          </div>
          <button className="icon-btn" onClick={onClose} style={{ width: 30, height: 30 }}>
            <X size={14} />
          </button>
        </div>

        {native ? (
          <div
            className="ok-box"
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: 8,
              marginBottom: 16,
              background: 'var(--accent-soft)',
              color: 'var(--accent-ink)',
            }}
          >
            <KeyRound size={14} style={{ flex: 'none', marginTop: 2 }} />
            <span>
              手机 App 里请用<strong>访问令牌</strong>登录：先在浏览器打开 Canvas
              生成令牌，再粘贴到下面。
            </span>
          </div>
        ) : (
          <div className="seg" style={{ marginBottom: 18, width: '100%' }}>
            <button
              data-on={tab === 'sso'}
              onClick={() => setTab('sso')}
              style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
            >
              <Globe size={13} /> 统一身份认证
            </button>
            <button
              data-on={tab === 'token'}
              onClick={() => setTab('token')}
              style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
            >
              <KeyRound size={13} /> 访问令牌
            </button>
          </div>
        )}

        {err && <div className="error-box">{err}</div>}
        {phase === 'ok' && (
          <div className="ok-box" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <CheckCircle2 size={14} /> 登录成功，正在同步数据…
          </div>
        )}

        {!native && tab === 'sso' && (
          <div>
            <div className="step">
              <span className="step-n">1</span>
              <div>
                点击下方按钮，应用会打开一个浏览器窗口并跳转到
                <strong> iam.tongji.edu.cn </strong>
                统一身份认证页。
              </div>
            </div>
            <div className="step">
              <span className="step-n">2</span>
              <div>输入你的学号和密码（也支持手机验证码），完成登录。</div>
            </div>
            <div className="step">
              <span className="step-n">3</span>
              <div>
                看到 Canvas 首页后，窗口会自动关闭，凭证被安全地保存到本机。
                之后无需重复登录。
              </div>
            </div>

            {phase === 'waiting' && (
              <div
                className="ok-box"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  background: 'var(--accent-soft)',
                  color: 'var(--accent-ink)',
                }}
              >
                <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} />
                {status}
              </div>
            )}

            <button
              className="btn"
              data-variant="primary"
              style={{ width: '100%', marginTop: 18 }}
              onClick={() => void startSSO()}
              disabled={busy}
            >
              {busy ? (
                <>
                  <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} /> 等待登录中…
                </>
              ) : (
                <>
                  <Globe size={14} /> 打开登录窗口
                </>
              )}
            </button>
          </div>
        )}

        {tab === 'token' && (
          <div>
            <div className="form-row">
              <label className="form-label">个人访问令牌</label>
              <input
                className="input"
                placeholder="粘贴形如 1234~abcdef... 的令牌"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && void submitToken()}
                spellCheck={false}
                autoFocus
              />
              <div className="form-hint">
              在 Canvas 里依次打开「账户 → 设置 → 新建访问令牌」，生成后复制到这里。
              令牌只显示一次，请注意保存。
              {native && (
                <>
                  <br />
                  手机上没有这个入口时，可先在电脑浏览器生成，再用微信/文件传到手机粘贴。
                </>
              )}
            </div>
            </div>

            <a
              className="link-btn"
              href="https://canvas.tongji.edu.cn/profile/settings"
              target="_blank"
              rel="noreferrer"
              style={{ fontSize: 12 }}
            >
              去 Canvas 生成令牌 <ExternalLink size={11} />
            </a>

            <button
              className="btn"
              data-variant="primary"
              style={{ width: '100%', marginTop: 18 }}
              onClick={() => void submitToken()}
              disabled={busy || !token.trim()}
            >
              {busy ? (
                <>
                  <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} /> 验证中…
                </>
              ) : (
                <>
                  <KeyRound size={14} /> 验证并登录
                </>
              )}
            </button>
          </div>
        )}

        <div
          className="form-hint"
          style={{
            marginTop: 18,
            paddingTop: 14,
            borderTop: '1px solid var(--line-soft)',
            display: 'flex',
            gap: 7,
            alignItems: 'flex-start',
          }}
        >
          <ShieldCheck size={13} style={{ flex: 'none', marginTop: 2 }} />
          <span>
            {native ? (
              <>
                令牌只保存在本机的应用私有存储里，请求由手机直接发往
                canvas.tongji.edu.cn，不经过任何第三方服务器。请勿在公共设备上保存令牌。
              </>
            ) : (
              <>
                本应用在本地运行，凭证写入{' '}
                <code style={{ fontSize: 10.5 }}>~/.tjcanvas/config.json</code>
                ，请求直接发往学校服务器，不经过任何第三方。请勿在公共电脑上登录。
              </>
            )}
          </span>
        </div>
      </div>
    </div>
  );
}
