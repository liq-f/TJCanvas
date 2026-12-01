import { useEffect, useRef, useState } from 'react';
import {
  Sparkles,
  Download,
  X,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  ArrowUpRight,
  ShieldCheck,
} from 'lucide-react';
import {
  APP_VERSION_CODE,
  APP_VERSION_NAME,
  canRequestInstall,
  cancelDownload,
  downloadApk,
  installApk,
  onDownloadProgress,
  openInstallPermission,
  type UpdateInfo,
} from '../lib/update';

type Phase = 'idle' | 'downloading' | 'ready' | 'installing' | 'error';

/**
 * 版本号从 1.0.0 起正式发布，之后每次改动都递增版本号（1.0.1、1.1.0 …）。
 * 只有当新旧版本名完全相同时，才补上「第 N 版」兜底，避免显示成 1.0.0 → 1.0.0。
 */
export function verLabel(name: string, code: number, sameName = false): string {
  return sameName ? `${name} · 第 ${code} 版` : name;
}

export default function UpdateModal({
  info,
  onClose,
  onSkip,
}: {
  info: UpdateInfo;
  onClose: () => void;
  /** 用户点「跳过这个版本」时调用 */
  onSkip: () => void;
}) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [percent, setPercent] = useState(0);
  const [received, setReceived] = useState(0);
  const [total, setTotal] = useState(info.size || 0);
  const [err, setErr] = useState('');
  const [needPerm, setNeedPerm] = useState(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    const off = onDownloadProgress((d) => {
      if (!mounted.current) return;
      setPercent(d.percent);
      setReceived(d.received);
      if (d.total > 0) setTotal(d.total);
    });
    return off;
  }, []);

  async function start() {
    setPhase('downloading');
    setErr('');
    setPercent(0);
    try {
      const ok = await canRequestInstall();
      if (!ok) {
        setNeedPerm(true);
        setPhase('idle');
        await openInstallPermission();
        return;
      }
      const r = await downloadApk(info);
      if (!mounted.current) return;
      setReceived(r.size);
      setPercent(100);
      setPhase('ready');
      await doInstall();
    } catch (e) {
      if (!mounted.current) return;
      setErr((e as Error).message || '下载失败');
      setPhase('error');
    }
  }

  async function doInstall() {
    setPhase('installing');
    try {
      await installApk();
      // 系统安装界面已经拉起，这里不用再等；用户装完回来就是新版本
      setTimeout(() => mounted.current && onClose(), 600);
    } catch (e) {
      if (!mounted.current) return;
      setErr((e as Error).message || '无法启动安装');
      setPhase('error');
    }
  }

  async function retry() {
    const ok = await canRequestInstall();
    if (!ok) {
      setNeedPerm(true);
      await openInstallPermission();
      return;
    }
    setNeedPerm(false);
    void start();
  }

  const mb = (n: number) => (n > 0 ? `${(n / 1024 / 1024).toFixed(1)} MB` : '');
  const busy = phase === 'downloading' || phase === 'installing';

  return (
    <div className="overlay" onClick={() => !busy && onClose()}>
      <div className="modal" onClick={(e) => e.stopPropagation()} style={{ width: 'min(440px, 100%)' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
          <div
            style={{
              width: 38,
              height: 38,
              borderRadius: 12,
              display: 'grid',
              placeItems: 'center',
              background: 'var(--accent-soft, rgba(11,90,168,.1))',
              color: 'var(--accent)',
              flex: 'none',
            }}
          >
            <Sparkles size={18} />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h2 className="modal-title" style={{ fontSize: 19 }}>
              有新版本可用
            </h2>
            <div className="modal-sub" style={{ marginBottom: 0 }}>
              济课 {verLabel(APP_VERSION_NAME, APP_VERSION_CODE)} →{' '}
              <strong style={{ color: 'var(--ink)' }}>
                {verLabel(info.versionName, info.versionCode, info.versionName === APP_VERSION_NAME)}
              </strong>
              {info.size > 0 ? ` · ${mb(info.size)}` : ''}
            </div>
          </div>
          <button
            className="icon-btn"
            onClick={onClose}
            disabled={busy}
            style={{ width: 30, height: 30, flex: 'none', opacity: busy ? 0.4 : 1 }}
          >
            <X size={14} />
          </button>
        </div>

        {info.notes && (
          <div
            style={{
              marginTop: 16,
              padding: '12px 14px',
              background: 'var(--surface-2, rgba(0,0,0,.03))',
              borderRadius: 12,
              fontSize: 12.5,
              lineHeight: 1.7,
              color: 'var(--ink-2)',
              maxHeight: 168,
              overflowY: 'auto',
              whiteSpace: 'pre-wrap',
            }}
          >
            {info.notes}
          </div>
        )}

        {phase === 'downloading' && (
          <div style={{ marginTop: 18 }}>
            <div
              style={{
                height: 7,
                borderRadius: 99,
                background: 'var(--line)',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  height: '100%',
                  width: `${percent < 0 ? 35 : percent}%`,
                  background: 'var(--accent)',
                  borderRadius: 99,
                  transition: 'width .2s linear',
                }}
              />
            </div>
            <div
              className="subtle"
              style={{ marginTop: 8, fontSize: 11.5, display: 'flex', justifyContent: 'space-between' }}
            >
              <span>
                {percent < 0 ? '正在下载…' : `正在下载 ${percent}%`}
                {total > 0 ? ` · ${mb(received)} / ${mb(total)}` : ''}
              </span>
              <button
                style={{ textDecoration: 'underline', color: 'var(--ink-3)' }}
                onClick={() => {
                  void cancelDownload();
                  setPhase('idle');
                  setPercent(0);
                }}
              >
                取消
              </button>
            </div>
          </div>
        )}

        {(phase === 'ready' || phase === 'installing') && (
          <div
            style={{
              marginTop: 18,
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              fontSize: 12.5,
              color: 'var(--ok, #167a4a)',
            }}
          >
            <CheckCircle2 size={15} /> 下载完成，正在打开安装界面…
          </div>
        )}

        {needPerm && phase === 'idle' && (
          <div
            style={{
              marginTop: 16,
              display: 'flex',
              gap: 9,
              padding: '11px 13px',
              borderRadius: 12,
              background: 'var(--warn-soft, rgba(196,140,20,.1))',
              fontSize: 12,
              lineHeight: 1.65,
              color: 'var(--ink-2)',
            }}
          >
            <ShieldCheck size={15} style={{ flex: 'none', marginTop: 1 }} />
            <span>
              系统还没允许济课安装应用。请在刚打开的设置页里打开「允许来自此来源的应用」，然后回来点「重试」。
            </span>
          </div>
        )}

        {phase === 'error' && (
          <div
            style={{
              marginTop: 16,
              display: 'flex',
              gap: 9,
              padding: '11px 13px',
              borderRadius: 12,
              background: 'var(--danger-soft)',
              fontSize: 12,
              lineHeight: 1.65,
              color: 'var(--danger)',
            }}
          >
            <AlertTriangle size={15} style={{ flex: 'none', marginTop: 1 }} />
            <span>{err}</span>
          </div>
        )}

        <div className="modal-actions">
          {phase === 'error' || needPerm ? (
            <button className="btn" data-variant="ghost" onClick={() => void retry()}>
              <Loader2 size={13} /> 重试
            </button>
          ) : (
            <button className="btn" data-variant="ghost" onClick={onSkip} disabled={busy}>
              跳过此版本
            </button>
          )}
          {phase === 'ready' ? (
            <button className="btn" data-variant="primary" onClick={() => void doInstall()}>
              <ArrowUpRight size={14} /> 立即安装
            </button>
          ) : (
            <button
              className="btn"
              data-variant="primary"
              onClick={() => void start()}
              disabled={busy}
            >
              {phase === 'downloading' ? (
                <>
                  <Loader2 size={14} className="spin" /> 下载中
                </>
              ) : (
                <>
                  <Download size={14} /> 立即更新
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
