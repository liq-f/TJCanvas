/**
 * 设备绑定：一个账号最多一台手机 + 一台平板。
 *
 * 为什么存在云端而不是本机：
 * 本机存的任何东西都拦不住「第二台手机直接登录」—— 那台手机根本不知道
 * 第一台的存在。所以绑定记录必须落在账号上。
 *
 * 存哪儿：Canvas 自带的 custom_data（`PUT /api/v1/users/:id/custom_data/<scope>?ns=...`）。
 * 这是 Canvas 官方给第三方 App 存附属数据用的口子，学生对自己的 user 有
 * `:manage` 权限（`app/models/user.rb` 里 `given { |user| user == self }` 那段
 * 就把 manage 授给了本人），所以不需要任何后台服务、不需要额外账号体系，
 * 用同学自己的登录态就能读写。
 *
 * 为什么一台设备一个 scope：
 * custom_data 的 `set_data` 是按 scope 逐层**合并**的（`CustomData#set_data`
 * → `set_hash_data_from_scope`），不是整份覆盖。把每台设备写成
 * `devices/<deviceId>` 这个子 scope，两台设备同时写也只会各写各的格子，
 * 不会互相把对方抹掉。写成整个 `devices` 数组就会被后写的覆盖。
 */
import { CapacitorHttp } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { CANVAS_BASE, CanvasError, getSession, getToken } from './nativeApi';
import { CANVAS_ORIGIN } from './tjAuth';

/** 反向域名，避免和别的 Canvas 应用撞 namespace */
const NS = 'cn.tjcanvas.app';
/** 所有设备记录都挂在 devices/<deviceId> 下 */
const SCOPE = 'devices';

const K_DEVICE = 'tj.device';
/** 上次「这台设备已确认可用」的记录，冷启动靠它零等待放行 */
const K_PASS = 'tj.device.pass';

export type DeviceKind = 'phone' | 'tablet';

export type DeviceRec = {
  id: string;
  kind: DeviceKind;
  /** 给人看的名字，比如「Pixel 7」 */
  label: string;
  /** 首次绑定时间，ISO */
  boundAt: string;
  /** 最近一次打开 App 的时间，ISO */
  lastSeen: string;
  /** 被别的同类设备顶掉的时间；有值表示这台已经让位了 */
  revokedAt?: string;
};

export type DeviceCheck =
  | { ok: true; device: DeviceRec }
  /** 同一类设备已经有别的机器绑着，需要用户决定要不要接管 */
  | { ok: false; reason: 'conflict'; device: DeviceRec; other: DeviceRec }
  /** 这台机器的绑定被别的设备顶掉了（在别处点了「换成这台」） */
  | { ok: false; reason: 'evicted'; device: DeviceRec; other: DeviceRec }
  /** 云端读不到 / 网络挂了，不该因此把人挡在门外 */
  | { ok: false; reason: 'unavailable'; error: string };

/* ------------------------------- 本机标识 -------------------------------- */

/**
 * 放行记录的存活时长。
 *
 * 它**不决定能不能用**（能不能用每次都要问云端），只决定冷启动时要不要
 * 在顶部挂一条「正在核对设备…」。一天之内不再打扰，超过一天就露个进度条。
 */
const PASS_TTL = 24 * 3600 * 1000;

/** 设备检查是查一个小 JSON，不该用拉课表那种十几秒的超时 */
const NET = { connectTimeout: 6000, readTimeout: 8000 };

let deviceCache: DeviceRec | null = null;

function randomId(): string {
  // crypto.randomUUID 在 Android WebView（Chrome 92+）都有，兜底给个时间戳随机串
  const c = globalThis.crypto as Crypto | undefined;
  if (c?.randomUUID) return c.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * 手机还是平板：按最短边算。
 *
 * Android 的判定惯例是 sw >= 600dp 算平板，这里用 CSS 像素近似
 * （WebView 的 CSS px 基本等于 dp）。比读 Build 配置省事，也不需要改原生代码。
 */
export function detectKind(): DeviceKind {
  if (typeof window === 'undefined') return 'phone';
  const w = window.screen?.width || window.innerWidth || 0;
  const h = window.screen?.height || window.innerHeight || 0;
  const short = Math.min(w, h);
  return short >= 600 ? 'tablet' : 'phone';
}

/**
 * 从 UA 里猜机型名。
 *
 * Android WebView 的 UA 形如
 * `Mozilla/5.0 (Linux; Android 13; Pixel 7 Build/TQ3A.230805.001; wv) ...`
 * 分号里第二段就是 Build.MODEL。猜不到就退成「这台手机 / 这台平板」。
 */
export function deviceLabel(kind: DeviceKind): string {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  const m = /Android[^;]*;\s*([^;)]+?)(?:\s+Build\/|\))/i.exec(ua);
  const model = m?.[1]?.trim();
  if (model && model.length <= 40) return model;
  return kind === 'tablet' ? '这台平板' : '这台手机';
}

/** 读（或首次生成）本机设备记录。id 一旦生成就不再变，换设备才会有新 id。 */
export async function localDevice(): Promise<DeviceRec> {
  if (deviceCache) return deviceCache;
  const { value } = await Preferences.get({ key: K_DEVICE });
  if (value) {
    try {
      const d = JSON.parse(value) as DeviceRec;
      if (d?.id) {
        deviceCache = d;
        return d;
      }
    } catch {
      /* 坏了就重建 */
    }
  }
  const kind = detectKind();
  const d: DeviceRec = {
    id: randomId(),
    kind,
    label: deviceLabel(kind),
    boundAt: new Date().toISOString(),
    lastSeen: new Date().toISOString(),
  };
  await Preferences.set({ key: K_DEVICE, value: JSON.stringify(d) });
  deviceCache = d;
  return d;
}

/** 清掉本机记录（退出登录 / 被顶掉时用），下次会当成新设备 */
export async function forgetLocalDevice(): Promise<void> {
  deviceCache = null;
  await Preferences.remove({ key: K_DEVICE });
  await Preferences.remove({ key: K_PASS });
}

/* ------------------------------ 放行快照 -------------------------------- */

/**
 * 「这台设备上次核对通过」的本地快照。
 *
 * 它的唯一用途是让冷启动**不必等网络**就能把界面画出来：有快照就先当通过，
 * 后台再问一次云端。云端说不行时照样会弹冲突框 —— 放行是乐观的，判定权
 * 始终在服务端，这里只是把「等一个 JSON 回来」从关键路径上挪走。
 */
export type DevicePass = { deviceId: string; at: number };

let passCache: DevicePass | null | undefined;

export async function localPass(): Promise<DevicePass | null> {
  if (passCache !== undefined) return passCache;
  try {
    const { value } = await Preferences.get({ key: K_PASS });
    passCache = value ? (JSON.parse(value) as DevicePass) : null;
  } catch {
    passCache = null;
  }
  return passCache;
}

async function savePass(deviceId: string): Promise<void> {
  const p: DevicePass = { deviceId, at: Date.now() };
  passCache = p;
  await Preferences.set({ key: K_PASS, value: JSON.stringify(p) }).catch(() => undefined);
}

export async function clearPass(): Promise<void> {
  passCache = null;
  await Preferences.remove({ key: K_PASS }).catch(() => undefined);
}

/**
 * 冷启动时能不能先放行。
 *
 * 条件：同一个 deviceId，且快照没过期。换了设备（id 变了）就不算 ——
 * 新设备本来就该老老实实核一次，那才是绑定真正起作用的时候。
 */
export async function quickPass(): Promise<boolean> {
  const [me, p] = await Promise.all([localDevice(), localPass()]);
  if (!p || p.deviceId !== me.id) return false;
  return Date.now() - p.at < PASS_TTL;
}


/* -------------------------------- 云端读写 -------------------------------- */

/**
 * 拼 custom_data 的 URL。
 *
 * `user_id` 用 `self`：`api_find_all` 对 User 集合会把 "self" 换成
 * `@current_user.id`（见 `lib/api.rb` 里 `api_find_all` 的第一段），
 * 所以不需要先知道自己的数字 id。
 */
function cdUrl(scope?: string): string {
  const base = `${CANVAS_BASE}/api/v1/users/self/custom_data`;
  const path = scope ? `${base}/${scope}` : base;
  return `${path}?ns=${encodeURIComponent(NS)}`;
}

async function authHeaders(): Promise<Record<string, string>> {
  const token = await getToken();
  if (token) return { Authorization: `Bearer ${token}` };
  const session = await getSession();
  const cookie = session?.[CANVAS_ORIGIN];
  if (!cookie) throw new CanvasError('还没有登录，请先用学号密码登录。', 401);
  const headers: Record<string, string> = { Cookie: cookie };
  // 写请求要带 CSRF：Cookie 里那个 _csrf_token 本身就是已掩码的 token，
  // 原样回传即可（见 nativeApi.csrfFromCookie 的说明）
  const t = /(?:^|;\s*)_csrf_token=([^;]+)/.exec(cookie)?.[1];
  if (t) headers['X-CSRF-Token'] = decodeURIComponent(t);
  return headers;
}

async function readAll(): Promise<Record<string, DeviceRec>> {
  const headers = { ...(await authHeaders()), Accept: 'application/json' };
  const res = await CapacitorHttp.get({
    url: cdUrl(SCOPE),
    headers,
    ...NET,
  });
  // 400 = 这个 namespace 下还没有任何数据（CustomDataController#require_custom_data
  // 的 `no data for scope`），也就是「从没绑过设备」，不是错误
  if (res.status === 400) return {};
  if (res.status >= 400) throw new CanvasError(`读取设备列表失败（${res.status}）`, res.status);
  const data = (res.data as { data?: unknown })?.data;
  if (!data || typeof data !== 'object') return {};
  const out: Record<string, DeviceRec> = {};
  for (const [k, v] of Object.entries(data as Record<string, unknown>)) {
    if (v && typeof v === 'object') out[k] = v as DeviceRec;
  }
  return out;
}

async function writeOne(d: DeviceRec): Promise<void> {
  const headers = { ...(await authHeaders()), Accept: 'application/json', 'Content-Type': 'application/json' };
  const res = await CapacitorHttp.put({
    url: cdUrl(`${SCOPE}/${d.id}`),
    headers,
    // 必须是 { ns, data } 这个信封：控制器读的是 params[:ns] / params[:data]
    data: { ns: NS, data: d },
    ...NET,
  });
  if (res.status >= 400) throw new CanvasError(`保存设备信息失败（${res.status}）`, res.status);
}

async function removeOne(id: string): Promise<void> {
  const headers = { ...(await authHeaders()), Accept: 'application/json' };
  const res = await CapacitorHttp.request({
    url: cdUrl(`${SCOPE}/${id}`),
    method: 'DELETE',
    headers,
    ...NET,
  });
  // 404/400 说明本来就没有，当成已删除
  if (res.status >= 400 && res.status !== 400 && res.status !== 404) {
    throw new CanvasError(`移除旧设备失败（${res.status}）`, res.status);
  }
}

/* --------------------------------- 判定 ---------------------------------- */

/**
 * 检查这台设备能不能用。
 *
 * 规则只有一条：**同一种设备（手机 / 平板）只允许一台**。
 * 手机和平板各占一个名额，所以「手机 + 平板」同时在线是正常的。
 *
 * 两个细节值得说明：
 *
 * 1. 让位用 `revokedAt` 标记，而不是删掉旧记录。删掉的话，被顶掉的那台
 *    再打开时看到的是空的 devices 表，会以为自己是新设备直接占坑，
 *    两台机器就互相顶来顶去。留一条带 revokedAt 的记录，被顶的那台
 *    能明确知道自己被换了。
 *
 * 2. 同类出现两台「活着」的记录时，按 `boundAt` **晚的赢**（最近绑定的那台说了算）。
 *    正常流程里不该出现这种情况，但两台新手机同时首次打开、或者换机时
 *    写到一半断网就会撞上。定一个明确的赢家，输的那台标成已让位，
 *    就不会两边都判对方是入侵者、双双被踢 —— 那等于把账号锁死，
 *    比串号严重得多。
 *
 * 网络失败一律放行（unavailable）：绑定是防串号，不是防盗版，
 * 没网的时候把人锁在门外比串号严重得多。
 */
export async function checkDevice(): Promise<DeviceCheck> {
  const me = await localDevice();
  let all: Record<string, DeviceRec>;
  try {
    all = await readAll();
  } catch (e) {
    return { ok: false, reason: 'unavailable', error: (e as Error).message };
  }

  const mine = all[me.id];
  const live = Object.values(all)
    .filter((d) => d.kind === me.kind && !d.revokedAt)
    .sort((a, b) => (b.boundAt || '').localeCompare(a.boundAt || ''));
  const others = live.filter((d) => d.id !== me.id);

  // 本机这条记录被标记为已让位 -> 被顶掉了。
  // 但如果对面已经腾空（对方退出登录了），名额就是空的，本机可以直接拿回来。
  if (mine?.revokedAt && others.length) {
    return { ok: false, reason: 'evicted', device: mine, other: others[0] };
  }

  if (!mine) {
    // 本机没绑过。同类设备已有别人占着 -> 冲突；否则直接占坑。
    if (others.length) {
      return { ok: false, reason: 'conflict', device: me, other: others[0] };
    }
    const bound = { ...me, boundAt: new Date().toISOString(), lastSeen: new Date().toISOString() };
    // 占坑写云端不阻塞判定：名额是空的，本机已经可以用了，
    // 这一次 PUT 失败了下次打开会再写一遍，没必要让人盯着转圈。
    void writeOne(bound).catch(() => undefined);
    deviceCache = bound;
    void savePass(bound.id);
    return { ok: true, device: bound };
  }

  if (others.length) {
    // 同类有两台活着：最近绑定的赢，输的那台标成已让位。
    const winner = live[0];
    if (winner.id !== me.id) {
      return { ok: false, reason: 'evicted', device: mine, other: winner };
    }
    for (const o of others) {
      await writeOne({ ...o, revokedAt: new Date().toISOString() }).catch(() => undefined);
    }
  }

  // 正常（或被顶掉后名额已空）：更新 lastSeen，顺手清掉自己的 revokedAt
  const { revokedAt: _drop, ...rest } = mine;
  const touched: DeviceRec = { ...rest, lastSeen: new Date().toISOString() };
  // 同理：lastSeen 只是给别人看的，写失败不影响这台机器能不能用
  void writeOne(touched).catch(() => undefined);
  deviceCache = touched;
  void savePass(touched.id);
  return { ok: true, device: touched };
}

/**
 * 接管：把同类设备里的旧机器标成已让位，这台占坑。
 * 用户换手机时唯一出路，没有它换机就等于永久锁死。
 */
export async function takeOver(other: DeviceRec): Promise<DeviceRec> {
  const me = await localDevice();
  // 先写新记录再标记旧的：中途断网的话，最坏是两台都活着（下次打开会再判一次），
  // 反过来则可能两台都不活着 —— 那才是真的把人锁在外面。
  //
  // 这里显式解构掉 revokedAt 而不是写 `revokedAt: undefined`：
  // 对象要经过 CapacitorHttp 序列化成 JSON，带 undefined 值的键在
  // 原生侧转 JSObject 时可能直接抛错，干脆不产生这个键。
  const { revokedAt: _drop, ...rest } = me;
  const bound: DeviceRec = {
    ...rest,
    boundAt: me.boundAt || new Date().toISOString(),
    lastSeen: new Date().toISOString(),
  };
  await writeOne(bound);
  if (other.id !== bound.id) {
    await writeOne({ ...other, revokedAt: new Date().toISOString() }).catch(() => undefined);
  }
  deviceCache = bound;
  void savePass(bound.id);
  return bound;
}

/** 退出登录时把本机从云端摘掉，免得占着名额 */
export async function releaseDevice(): Promise<void> {
  const me = await localDevice();
  await removeOne(me.id).catch(() => undefined);
  await forgetLocalDevice();
}

/**
 * 有没有可用的登录态。
 *
 * 用 token / cookie 判断而不是 getUser()：设备检查在 App 启动最早期就跑，
 * 那时 Canvas 的 user 信息可能还没拉过，getUser() 会返回 null，
 * 于是闸门会误判成「没登录」直接放行 —— 那样绑定就形同虚设。
 */
export async function hasLogin(): Promise<boolean> {
  const token = await getToken().catch(() => null);
  if (token) return true;
  const session = await getSession().catch(() => null);
  return Boolean(session?.[CANVAS_ORIGIN]);
}
