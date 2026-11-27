import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ExternalLink,
  KeyRound,
  LogOut,
  MonitorSmartphone,
  Palette,
  ShieldCheck,
  Sparkles,
  UserRound,
  Video,
} from 'lucide-react';
import type { AppConfig } from '../lib/api';
import { api } from '../lib/api';
import { isNative } from '../lib/platform';

export default function SettingsView({
  config,
  onChanged,
  onLogin,
  onBack,
}: {
  config: AppConfig;
  onChanged: () => void;
  onLogin: () => void;
  onBack: () => void;
}) {
  const native = isNative();
  const [s, setS] = useState(config.settings);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => setS(config.settings), [config.settings]);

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
          <div className="switch">
            <div>
              <div className="switch-label">主题</div>
              <div className="switch-desc">跟随系统或固定明暗</div>
            </div>
            <div className="seg">
              {(['auto', 'light', 'dark'] as const).map((t) => (
                <button key={t} data-on={s.theme === t} onClick={() => void patch({ theme: t })}>
                  {t === 'auto' ? '自动' : t === 'light' ? '浅色' : '深色'}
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
              <ShieldCheck size={13} /> 关于
            </div>
          </div>
          <div className="form-hint" style={{ lineHeight: 1.9 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 6 }}>
              <Sparkles size={12} /> TJCanvas 1.0 · {native ? 'Android 客户端' : '本地桌面端'}
            </div>
            非官方客户端，与同济大学及 Instructure 无关。
            <br />
            仅代表个人学习用途，请勿用于批量抓取或商业分发。
            <br />
            数据来源：Canvas LMS REST API、look.tongji.edu.cn。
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
