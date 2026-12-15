import { useEffect, useRef, useState } from 'react';
import { Smartphone, Tablet, Loader2, LogOut, ArrowRightLeft, ShieldAlert } from 'lucide-react';
import { checkDevice, hasLogin, quickPass, takeOver, releaseDevice, type DeviceRec } from '../lib/device';
import { isNative } from '../lib/platform';
import { api } from '../lib/api';

type State =
  | { s: 'ok' }
  | { s: 'conflict'; other: DeviceRec }
  | { s: 'evicted'; mine: DeviceRec; other?: DeviceRec }
  | { s: 'busy' };

/**
 * 设备闸门：一台手机 + 一台平板。
 *
 * 检查放在 App 里而不是登录弹窗里，因为「换个号登录」和「同一台机器被顶掉」
 * 是两条完全不同的路径，放登录里只能覆盖前一条。
 *
 * 关于「要不要挡住界面」——这里的原则是**先给界面，再补核对**：
 *
 * 冷启动时如果本机留有「上次核对通过」的快照（24 小时内、同一个 deviceId），
 * 直接放行把课表画出来，同时后台静默再问一次云端。云端说不行（被顶掉 /
 * 名额被占）时照样弹框，判定权始终在服务端；这里省掉的只是「为了一个
 * 几百毫秒的 JSON 往返，让人盯着一个全屏转圈」。
 *
 * 没有快照时（首次安装、刚换机、快照过期）也不再把整个 App 挡在遮罩后面，
 * 而是照常渲染，只在顶部挂一条细提示条。真正被拒绝时才用全屏框盖住。
 *
 * 刻意不做的事：
 * - 只在原生 App 里生效。桌面网页版是浏览器，同一台电脑开两个浏览器窗口
 *   本来就不该算两台设备，绑了反而莫名其妙。
 * - 没登录就直接放行，别让登录页被自己的闸门挡住。
 * - 网络失败不拦人（checkDevice 返回 unavailable 时直接放行）
 * - 不自动踢掉旧设备。自动踢的话，两个人来回登录会互相顶，谁也稳不住；
 *   让用户自己点「换到这台」，责任清楚，也不会误伤。
 */
export default function DeviceGate({ children }: { children: React.ReactNode }) {
  /**
   * 初始就是放行态：界面立刻渲染，核对在后台跑。
   *
   * 以前这里初值是 checking，于是冷启动先画一个全屏转圈，等云端回话才
   * 换成课表 —— 那一个来回就是用户说的「核对身份又要好久」。
   */
  const [state, setState] = useState<State>({ s: 'ok' });

  /**
   * 后台核对进行中（顶部细条用）。
   *
   * 和 state.s 分开：state 决定「能不能用」，这个只决定「要不要说一声在核对」。
   * 已经放行的人不需要看见它，没有快照的人才需要知道「还在核」。
   */
  const [pending, setPending] = useState(false);

  /** 卸载后不要再 setState（用户可能在核对途中退出登录并 reload） */
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  /**
   * @param silent true = 后台核对：不改动已有界面，只在结论是「不让用」时弹框。
   */
  async function run(silent = false) {
    if (!isNative()) {
      if (alive.current) setState({ s: 'ok' });
      return;
    }
    if (!(await hasLogin())) {
      if (alive.current) setState({ s: 'ok' });
      return;
    }

    if (!silent) setPending(true);
    const r = await checkDevice();
    if (!alive.current) return;
    setPending(false);

    if (r.ok) {
      setState({ s: 'ok' });
      return;
    }
    if (r.reason === 'unavailable') {
      // 没网/接口挂了：不拦
      console.warn('[济课] 设备检查跳过：', r.error);
      setState({ s: 'ok' });
      return;
    }
    if (r.reason === 'conflict') {
      setState({ s: 'conflict', other: r.other });
      return;
    }
    setState({ s: 'evicted', mine: r.device, other: r.other });
  }

  useEffect(() => {
    void (async () => {
      // 有快照：一声不吭地核，界面已经在用了
      if (await quickPass()) {
        if (!alive.current) return;
        void run(true);
        return;
      }
      // 没有快照（首次安装 / 刚换机 / 快照过期）：照常渲染，挂一条提示
      if (!alive.current) return;
      void run(false);
    })();
  }, []);

  /**
   * 登录完成后再查一次。
   *
   * 冷启动时如果还没登录，闸门是直接放行的（不能拿登录页开刀）；用户随后
   * 在弹窗里登录成功后如果不复查，这个账号就永远绑不上，第二台手机再登录
   * 时也照样放行 —— 绑定等于没做。所以登录成功要补一次检查。
   */
  useEffect(() => {
    const onLogin = () => void run(false);
    window.addEventListener('tj:login', onLogin);
    return () => window.removeEventListener('tj:login', onLogin);
  }, []);

  /**
   * 回到前台时复查，用来让「在另一台设备上换机」尽快生效。
   *
   * 只在已放行状态下复查，且两分钟内最多一次：复查要发请求，频繁切前后台
   * 没必要每次都打；而 checking 状态本身就在等结果，不需要叠加。
   */
  useEffect(() => {
    let last = 0;
    const onVis = () => {
      if (document.visibilityState !== 'visible') return;
      if (state.s !== 'ok') return;
      const now = Date.now();
      if (now - last < 120_000) return;
      last = now;
      void run(true);
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [state.s]);

  async function doTakeOver(other: DeviceRec) {
    setState({ s: 'busy' });
    try {
      await takeOver(other);
      setState({ s: 'ok' });
    } catch (e) {
      alert((e as Error).message || '换机失败，请稍后再试');
      setState({ s: 'conflict', other });
    }
  }

  async function doLogout() {
    setState({ s: 'busy' });
    await releaseDevice().catch(() => undefined);
    await api.logout().catch(() => undefined);
    location.reload();
  }

  if (state.s === 'ok') {
    return (
      <>
        {pending && (
          <div className="gate-bar" role="status">
            <Loader2 size={12} className="spin" />
            正在核对设备…
          </div>
        )}
        {children}
      </>
    );
  }

  if (state.s === 'busy') {
    return (
      <div className="overlay">
        <div className="modal" style={{ textAlign: 'center', padding: '38px 24px' }}>
          <Loader2 size={26} className="spin" style={{ margin: '0 auto 14px' }} />
          <div className="subtle" style={{ fontSize: 13 }}>
            正在处理…
          </div>
        </div>
      </div>
    );
  }

  if (state.s === 'evicted') {
    return (
      <div className="overlay">
        <div className="modal">
          <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
            <ShieldAlert size={22} style={{ flex: 'none', marginTop: 2, color: 'var(--warn, #d97706)' }} />
            <div style={{ flex: 1 }}>
              <h2 className="modal-title">账号已在另一台设备登录</h2>
              <p className="modal-sub">
                这个账号已经在另一台{state.mine.kind === 'tablet' ? '平板' : '手机'}上登录了，
                这台设备的登录状态已失效。为了安全，每类设备同一时间只能用一台。
              </p>
              <p className="modal-sub" style={{ marginBottom: 0 }}>
                如果那台设备是你自己的，可以在那台设备的「设置 → 退出登录」里释放名额，
                然后回到这里重试。
              </p>
            </div>
          </div>
          <div className="modal-actions">
            <button className="btn btn-sm" onClick={() => void run(false)}>
              重试
            </button>
            <button className="btn btn-sm" data-variant="primary" onClick={() => void doLogout()}>
              <LogOut size={13} /> 退出登录
            </button>
          </div>
        </div>
      </div>
    );
  }

  // conflict：同类设备已被占用
  const Icon = state.other.kind === 'tablet' ? Tablet : Smartphone;
  const kindText = state.other.kind === 'tablet' ? '平板' : '手机';
  const when = (() => {
    const t = new Date(state.other.lastSeen || state.other.boundAt).getTime();
    if (!Number.isFinite(t)) return '';
    const d = Math.floor((Date.now() - t) / 86400_000);
    if (d <= 0) return '今天还用过';
    if (d === 1) return '昨天用过';
    return `${d} 天前用过`;
  })();

  return (
    <div className="overlay">
      <div className="modal">
        <h2 className="modal-title">这个账号已经绑了一台{kindText}</h2>
        <p className="modal-sub">
          一个账号可以同时在一台手机和一台平板上登录，但同一类设备只能有一台。
        </p>

        <div
          className="card"
          style={{ display: 'flex', gap: 11, alignItems: 'center', padding: '13px 14px', marginBottom: 16 }}
        >
          <Icon size={20} style={{ flex: 'none', color: 'var(--ink-3)' }} />
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ fontWeight: 600, fontSize: 13.5 }}>{state.other.label || `另一台${kindText}`}</div>
            <div className="subtle" style={{ fontSize: 11.5 }}>
              {when}
              {when ? ' · ' : ''}已绑定
            </div>
          </div>
        </div>

        <p className="modal-sub" style={{ marginBottom: 0 }}>
          如果那台{kindText}已经不用了（换机、刷机、丢了），点下面的按钮把名额换到这台。
          那台设备上的济课会退出登录。
        </p>

        <div className="modal-actions">
          <button className="btn btn-sm" onClick={() => void doLogout()}>
            <LogOut size={13} /> 退出登录
          </button>
          <button
            className="btn btn-sm"
            data-variant="primary"
            onClick={() => void doTakeOver(state.other)}
          >
            <ArrowRightLeft size={13} /> 换到这台设备
          </button>
        </div>
      </div>
    </div>
  );
}
