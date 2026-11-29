import { useEffect, useRef, useState } from 'react';
import {
  X,
  KeyRound,
  Globe,
  Loader2,
  CheckCircle2,
  ExternalLink,
  ShieldCheck,
  UserRound,
  Lock,
  Eye,
  EyeOff,
} from 'lucide-react';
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
  // App 里默认学号密码；桌面端默认统一身份认证浏览器
  const [tab, setTab] = useState<'password' | 'token'>(native ? 'password' : 'token');
  const [showToken, setShowToken] = useState(false);

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [reveal, setReveal] = useState(false);

  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [status, setStatus] = useState('');
  const [phase, setPhase] = useState<'idle' | 'waiting' | 'ok'>('idle');
  const poll = useRef<number | null>(null);

  // 打开时回填保存过的学号
  useEffect(() => {
    if (!native) return;
    void api.savedCredentials().then((c) => {
      if (c.username) setUsername(c.username);
    });
  }, [native]);

  useEffect(() => {
    return () => {
      if (poll.current) window.clearInterval(poll.current);
    };
  }, []);

  async function submitPassword() {
    if (!username.trim() || !password) return;
    setErr('');
    setBusy(true);
    setStatus('正在连接同济统一身份认证…');
    try {
      await api.loginPassword(username.trim(), password, remember);
      setPhase('ok');
      setTimeout(onDone, 600);
    } catch (e) {
      setErr((e as Error).message || '登录失败');
      setBusy(false);
    }
  }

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
            <h2 className="modal-title">登录同济账号</h2>
            <p className="modal-sub">
              {native
                ? '用统一身份认证的学号和密码登录，一次登录即可同时访问 Canvas、教务系统和录课回看。凭据只加密保存在这台手机上。'
                : '登录后，作业 DDL、课程、成绩会从 canvas.tongji.edu.cn 实时同步到本机。凭据只保存在本地。'}
            </p>
          </div>
          <button className="icon-btn" onClick={onClose} style={{ width: 30, height: 30 }}>
            <X size={14} />
          </button>
        </div>

        {err && <div className="error-box">{err}</div>}
        {phase === 'ok' && (
          <div className="ok-box" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <CheckCircle2 size={14} /> 登录成功，正在同步数据…
          </div>
        )}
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

        {/* ---------------- App：学号 + 密码 ---------------- */}
        {native && tab === 'password' && (
          <div>
            <div className="form-row">
              <label className="form-label">学号 / 工号</label>
              <div className="input-wrap">
                <UserRound size={14} className="input-ico" />
                <input
                  className="input input-with-ico"
                  placeholder="例如 2333801"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  autoComplete="username"
                  spellCheck={false}
                  inputMode="text"
                />
              </div>
            </div>

            <div className="form-row">
              <label className="form-label">密码</label>
              <div className="input-wrap">
                <Lock size={14} className="input-ico" />
                <input
                  className="input input-with-ico input-with-ico-r"
                  type={reveal ? 'text' : 'password'}
                  placeholder="统一身份认证密码"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && void submitPassword()}
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  className="input-eye"
                  onClick={() => setReveal((v) => !v)}
                  aria-label={reveal ? '隐藏密码' : '显示密码'}
                >
                  {reveal ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>
            </div>

            <label className="check-row">
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
              />
              <span>记住密码（AES 加密后存在本机，不会上传）</span>
            </label>

            <button
              className="btn"
              data-variant="primary"
              style={{ width: '100%', marginTop: 16 }}
              onClick={() => void submitPassword()}
              disabled={busy || !username.trim() || !password}
            >
              {busy ? (
                <>
                  <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} /> 正在登录…
                </>
              ) : (
                <>
                  <Lock size={14} /> 登录
                </>
              )}
            </button>

            <button
              className="link-btn"
              style={{ marginTop: 12, fontSize: 12 }}
              onClick={() => {
                setTab('token');
                setShowToken(true);
              }}
            >
              密码登录不成功？改用访问令牌 <KeyRound size={11} />
            </button>
          </div>
        )}

        {/* ---------------- 桌面端：浏览器统一身份认证 ---------------- */}
        {!native && (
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
              <div>看到 Canvas 首页后，窗口会自动关闭，凭证被安全地保存到本机。</div>
            </div>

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

            <button
              className="link-btn"
              style={{ marginTop: 12, fontSize: 12 }}
              onClick={() => setShowToken((v) => !v)}
            >
              或者用访问令牌登录 <KeyRound size={11} />
            </button>
          </div>
        )}

        {/* ---------------- 访问令牌（备选） ---------------- */}
        {tab === 'token' && (native || showToken) && (
          <div style={{ marginTop: 16 }}>
            <div className="form-row">
              <label className="form-label">个人访问令牌</label>
              <input
                className="input"
                placeholder="粘贴形如 1234~abcdef... 的令牌"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && void submitToken()}
                spellCheck={false}
              />
              <div className="form-hint">
                在 Canvas 里依次打开「账户 → 设置 → 新建访问令牌」，生成后复制到这里。
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <a
                className="link-btn"
                href="https://canvas.tongji.edu.cn/profile/settings"
                target="_blank"
                rel="noreferrer"
                style={{ fontSize: 12 }}
              >
                去 Canvas 生成令牌 <ExternalLink size={11} />
              </a>
              {native && (
                <button
                  className="link-btn"
                  style={{ fontSize: 12 }}
                  onClick={() => {
                    setTab('password');
                    setShowToken(false);
                  }}
                >
                  返回密码登录
                </button>
              )}
            </div>

            <button
              className="btn"
              data-variant="primary"
              style={{ width: '100%', marginTop: 16 }}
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
                学号密码用 Android 系统密钥库（AndroidKeyStore）加密后保存在本机应用私有目录，
                不会上传到任何服务器。登录请求直接发往 iam.tongji.edu.cn。
              </>
            ) : (
              <>
                本应用在本地运行，凭证写入{' '}
                <code style={{ fontSize: 10.5 }}>~/.tjcanvas/config.json</code>
                ，请求直接发往学校服务器，不经过任何第三方。
              </>
            )}
          </span>
        </div>
      </div>
    </div>
  );
}
