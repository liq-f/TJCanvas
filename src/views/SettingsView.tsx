import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ExternalLink,
  KeyRound,
  LogOut,
  CalendarRange,
  MonitorSmartphone,
  Palette,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  UserRound,
  Video,
} from 'lucide-react';
import type { AppConfig } from '../lib/api';
import { api } from '../lib/api';
import { isNative } from '../lib/platform';
import { releaseDevice } from '../lib/device';
import { jwStatus, loginJw, logoutJw } from '../lib/jwClient';
import { DEFAULT_PALETTE, PALETTES } from '../lib/theme';
import { APP_VERSION_NAME, checkUpdate, type UpdateInfo } from '../lib/update';

export default function SettingsView({
  config,
  onChanged,
  onLogin,
  onBack,
  onShowUpdate,
}: {
  config: AppConfig;
  onChanged: () => void;
  onLogin: () => void;
  onBack: () => void;
  /** 手动检查到新版后，交给 App 弹出更新弹窗 */
  onShowUpdate: (info: UpdateInfo) => void;
}) {
  const native = isNative();
  const [s, setS] = useState(config.settings);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [jwOn, setJwOn] = useState<boolean | null>(null);
  const [jwBusy, setJwBusy] = useState(false);
  const [jwMsg, setJwMsg] = useState('');
  const [upBusy, setUpBusy] = useState(false);
  const [upMsg, setUpMsg] = useState('');

  async function checkNow() {
    setUpBusy(true);
    setUpMsg('');
    try {
      const r = await checkUpdate();
      if (r.status === 'available') {
        onShowUpdate(r.info);
        setUpMsg(`发现新版本 ${r.info.versionName}`);
      } else if (r.status === 'latest') {
        setUpMsg('已是最新版本');
      } else {
        setUpMsg(r.message || '检查失败，请稍后再试');
      }
    } finally {
      setUpBusy(false);
    }
  }

  useEffect(() => setS(config.settings), [config.settings]);

  useEffect(() => {
    void (async () => {
      const st = await jwStatus().catch(() => ({ token: false }));
      setJwOn(Boolean(st.token));
    })();
  }, []);

  async function connectJw() {
    setJwBusy(true);
    setJwMsg('');
    try {
      await loginJw();
      const st = await jwStatus();
      setJwOn(Boolean(st.token));
      if (!st.token) setJwMsg('还没有拿到教务处会话，请重试');
    } catch (e) {
      setJwMsg((e as Error).message);
    } finally {
      setJwBusy(false);
    }
  }

  async function disconnectJw() {
    setJwBusy(true);
    try {
      await logoutJw();
      setJwOn(false);
      setJwMsg('已断开教务处');
    } finally {
      setJwBusy(false);
    }
  }

  async function patch(p: Partial<AppConfig['settings']>) {
    const next = { ...s, ...p };
    setS(next);
    setSaving(true);
    try {
      await api.saveSettings(p);
      setMsg('已保存');
      setTimeout(() => setMsg(''), 1600);
      onChanged();
    } finally {
      setSaving(false);
    }
  }

  async function logout() {
    // 先把这个设备的绑定从云端摘掉再退登录：不摘的话名额一直被占着，
    // 同学退出登录后在别的手机上还是会被拦。
    await releaseDevice().catch(() => undefined);
    await api.logout();
    onChanged();
  }

  return (
    <div className="fade-in" style={{ maxWidth: 880 }}>
      <button className="link-btn" onClick={onBack} style={{ marginBottom: 14, color: 'var(--ink-3)' }}>
        <ArrowLeft size={13} /> 返回
      </button>

      <h1 className="greet" style={{ fontSize: 24 }}>
        设置
      </h1>
      <div className="subtle" style={{ marginBottom: 22 }}>
        {msg ? <span style={{ color: 'var(--ok)' }}>{msg}</span> : '账号、外观与提醒'}
      </div>

      <div className="settings-grid">
        <div className="card side-card">
          <div className="side-head">
            <div className="side-title">
              <UserRound size={13} /> 账号
            </div>
            <span className="pill" data-tone={config.mode === 'none' ? 'warn' : 'ok'}>
              {config.mode === 'none'
                ? '演示模式'
                : config.mode === 'token'
                ? '令牌登录'
                : '统一身份认证'}
            </span>
          </div>

          <div className="switch">
            <div>
              <div className="switch-label">{config.user?.name || '未登录'}</div>
              <div className="switch-desc">canvas.tongji.edu.cn</div>
            </div>
            {config.mode === 'none' ? (
              <button className="btn btn-sm" data-variant="primary" onClick={onLogin}>
                <KeyRound size={13} /> 登录
              </button>
            ) : (
              <button className="btn btn-sm" data-variant="danger" onClick={() => void logout()}>
                <LogOut size={13} /> 退出
              </button>
            )}
          </div>

          <div className="form-hint" style={{ marginTop: 12 }}>
            数据保存在本机 <code style={{ fontSize: 10.5 }}>{config.dataDir}</code>，
            不会上传到任何第三方服务器。所有请求直接由本机发往学校 Canvas。
          </div>

          <a
            className="link-btn"
            style={{ marginTop: 12, fontSize: 12 }}
            href="https://canvas.tongji.edu.cn/profile/settings"
            target="_blank"
            rel="noreferrer"
          >
            在 Canvas 生成访问令牌 <ExternalLink size={11} />
          </a>
        </div>

        <div className="card side-card">
          <div className="side-head">
            <div className="side-title">
              <Palette size={13} /> 外观
            </div>
          </div>
          <div className="switch" style={{ display: 'block' }}>
            <div style={{ marginBottom: 10 }}>
              <div className="switch-label">主题</div>
              <div className="switch-desc">跟随系统或固定明暗</div>
            </div>
            <div className="seg" style={{ width: '100%' }}>
              {(['auto', 'light', 'dark'] as const).map((t) => (
                <button
                  key={t}
                  data-on={s.theme === t}
                  onClick={() => void patch({ theme: t })}
                  style={{ flex: 1, padding: '8px 12px' }}
                >
                  {t === 'auto' ? '跟随系统' : t === 'light' ? '浅色' : '深色'}
                </button>
              ))}
            </div>
          </div>

          <div className="switch" style={{ display: 'block' }}>
            <div style={{ marginBottom: 12 }}>
              <div className="switch-label">配色</div>
              <div className="switch-desc">换个色调，深浅模式会一起变</div>
            </div>
            <div className="palette-grid">
              {PALETTES.map((p) => (
                <button
                  key={p.id}
                  className="palette-card"
                  data-on={(s.palette || DEFAULT_PALETTE) === p.id}
                  onClick={() => void patch({ palette: p.id })}
                  title={p.desc}
                >
                  <span
                    className="palette-dot"
                    style={{
                      background: `linear-gradient(140deg, hsl(${p.hue} ${p.sat}% 40%), hsl(${p.hue2} ${p.sat}% 52%))`,
                    }}
                  />
                  <span className="palette-text">
                    <span className="palette-name">{p.name}</span>
                    <span className="palette-desc">{p.desc}</span>
                  </span>
                  {((s.palette || DEFAULT_PALETTE) === p.id) && (
                    <Check size={13} className="palette-check" />
                  )}
                </button>
              ))}
            </div>
          </div>

          <div className="switch">
            <div>
              <div className="switch-label">截止提醒</div>
              <div className="switch-desc">DDL 进入 24 小时时高亮</div>
            </div>
            <button
              className="toggle"
              data-on={s.notifications}
              onClick={() => void patch({ notifications: !s.notifications })}
              aria-label="截止提醒"
            />
          </div>

          <div className="switch">
            <div>
              <div className="switch-label">隐藏已提交</div>
              <div className="switch-desc">列表里不显示已完成的作业</div>
            </div>
            <button
              className="toggle"
              data-on={s.hideCompleted}
              onClick={() => void patch({ hideCompleted: !s.hideCompleted })}
              aria-label="隐藏已提交"
            />
          </div>
        </div>

        <div className="card side-card">
          <div className="side-head">
            <div className="side-title">
              <CalendarRange size={13} /> 教务处
            </div>
            <span className="pill" data-tone={jwOn ? 'ok' : 'warn'}>
              {jwOn === null ? '检测中' : jwOn ? '已连接' : '未连接'}
            </span>
          </div>
          <div className="switch">
            <div>
              <div className="switch-label">1.tongji.edu.cn</div>
              <div className="switch-desc">课表与绩点的数据来源，需要单独授权一次</div>
            </div>
            {jwOn ? (
              <button className="btn btn-sm" data-variant="danger" onClick={() => void disconnectJw()} disabled={jwBusy}>
                <LogOut size={13} /> 断开
              </button>
            ) : (
              <button className="btn btn-sm" data-variant="primary" onClick={() => void connectJw()} disabled={jwBusy}>
                <KeyRound size={13} /> {jwBusy ? '等待登录…' : '连接'}
              </button>
            )}
          </div>
          <div className="form-hint" style={{ marginTop: 10 }}>
            {jwOn
              ? '会话保存在本机，过期后重新连接即可。课表与成绩都从这里读取，比 Canvas 准。'
              : native
              ? '点「连接」会打开统一身份认证，完成后自动返回。'
              : '点「连接」会弹出一个浏览器窗口，登录完成后自动关闭。'}
          </div>
          {jwMsg && (
            <div className="form-hint" style={{ marginTop: 8, color: 'var(--ink-3)' }}>
              {jwMsg}
            </div>
          )}
        </div>

        <div className="card side-card">
          <div className="side-head">
            <div className="side-title">
              <Video size={13} /> 录课回看
            </div>
          </div>
          <div className="form-row" style={{ marginBottom: 8 }}>
            <label className="form-label">平台地址</label>
            <input
              className="input"
              value={s.replayUrl}
              onChange={(e) => setS({ ...s, replayUrl: e.target.value })}
              onBlur={() => void patch({ replayUrl: s.replayUrl })}
              spellCheck={false}
            />
            <div className="form-hint">
              默认指向智慧教学媒体资源管理平台。如学校更换域名，可在此修改。
            </div>
          </div>
        </div>

        <div className="card side-card">
          <div className="side-head">
            <div className="side-title">
              <RefreshCw size={13} /> 版本更新
            </div>
            <span className="pill" data-tone="ok">
              v{APP_VERSION_NAME}
            </span>
          </div>
          <div className="switch">
            <div>
              <div className="switch-label">
                当前版本 v{APP_VERSION_NAME}
              </div>
              <div className="switch-desc">
                {native ? '每次启动自动检查，也可以现在手动查一次' : '桌面端不自动更新，手动检查'}
              </div>
            </div>
            <button className="btn btn-sm" onClick={() => void checkNow()} disabled={upBusy}>
              <RefreshCw size={13} className={upBusy ? 'spin' : undefined} />
              {upBusy ? '检查中…' : '检查更新'}
            </button>
          </div>
          {upMsg && (
            <div className="form-hint" style={{ marginTop: 10 }}>
              {upMsg}
            </div>
          )}
          <div className="form-hint" style={{ marginTop: 8 }}>
            更新包来自 GitHub Releases，点「检查更新」可以立刻查一次
          </div>
        </div>

        <div className="card side-card">
          <div className="side-head">
            <div className="side-title">
              <ShieldCheck size={13} /> 关于
            </div>
          </div>
          <div className="form-hint" style={{ lineHeight: 1.9 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 6 }}>
              <Sparkles size={12} /> 济课 {APP_VERSION_NAME} · {native ? 'Android 客户端' : '本地桌面端'}
            </div>
            非官方客户端，与同济大学及 Instructure 无关。
            <br />
            仅代表个人学习用途，请勿用于批量抓取或商业分发。
            <br />
            数据来源：Canvas LMS REST API、1.tongji.edu.cn（教务处）、look.tongji.edu.cn。
          </div>
          <div
            style={{
              display: 'flex',
              gap: 8,
              marginTop: 12,
              fontSize: 11,
              color: 'var(--ink-4)',
              alignItems: 'center',
            }}
          >
            <MonitorSmartphone size={12} />
            {native ? 'Android 客户端 · Capacitor' : '服务端口 5300 · 前端 5301'}
          </div>
        </div>
      </div>
      {saving && <div className="subtle" style={{ marginTop: 12, fontSize: 11 }}>保存中…</div>}
    </div>
  );
}
