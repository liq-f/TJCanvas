/**
 * 应用内更新：检查 GitHub 上的最新构建，并在 App 里直接下载安装。
 *
 * 为什么不用 github.com 的 releases 直链：
 * 这台机器（以及部分校园网）访问 github.com:443 会被 TLS 重置，但
 * api.github.com 和 release-assets.githubusercontent.com 是通的。
 * 所以走 Release API 拿 asset，再按 302 跟到 release-assets 下载。
 *
 * 版本号的唯一来源是 android/app/build.gradle，由 vite 注入成常量；
 * 远端版本号由 CI 在发版时写进 version.json 一起上传。
 */
import { Capacitor, registerPlugin } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { isNative } from './platform';

export const APP_VERSION_CODE: number = __APP_VERSION_CODE__;
export const APP_VERSION_NAME: string = __APP_VERSION_NAME__;

const OWNER = 'liq-f';
const REPO = 'TJCanvas';
const RELEASE_API = `https://api.github.com/repos/${OWNER}/${REPO}/releases/tags/latest`;

/** version.json 的兜底来源：Release 里没有时退回仓库里的那份 */
const MANIFEST_FALLBACKS = [
  `https://fastly.jsdelivr.net/gh/${OWNER}/${REPO}@main/version.json`,
  `https://raw.githubusercontent.com/${OWNER}/${REPO}/main/version.json`,
  `https://cdn.jsdelivr.net/gh/${OWNER}/${REPO}@main/version.json`,
];

const K_SKIP = 'tj.update.skip';
const K_LAST = 'tj.update.last';

export type UpdateInfo = {
  versionCode: number;
  versionName: string;
  notes: string;
  /** Release asset 的 API 地址，下载时用；网页端为空 */
  downloadUrl: string;
  size: number;
  publishedAt: string;
};

export type UpdateCheck =
  | { status: 'latest'; current: string }
  | { status: 'available'; info: UpdateInfo }
  | { status: 'error'; message: string };

type Asset = {
  name: string;
  size: number;
  id: number;
  browser_download_url: string;
};

type Release = {
  tag_name?: string;
  published_at?: string;
  assets?: Asset[];
  message?: string;
};

/** 原生下载插件（只在 Android 上有） */
interface TjUpdatePlugin {
  canInstall(): Promise<{ granted: boolean }>;
  openInstallSettings(): Promise<{ opened: boolean }>;
  download(o: { url: string; size?: number }): Promise<{ path: string; size: number }>;
  cancel(): Promise<{ cancelled: boolean }>;
  install(): Promise<{ launched: boolean }>;
  addListener(
    event: 'progress',
    cb: (d: { received: number; total: number; percent: number }) => void
  ): Promise<{ remove: () => void }>;
}

const TjUpdate = registerPlugin<TjUpdatePlugin>('TjUpdate');

export const canSelfInstall = (): boolean => isNative();

/* --------------------------------- 网络 ---------------------------------- */

/** GitHub 的 asset 接口必须带这个 header，否则返回 JSON 而不是字节 */
const BIN_HEADERS = { Accept: 'application/octet-stream' } as const;

async function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      p,
      new Promise<T>((_, rej) => {
        timer = setTimeout(() => rej(new Error('超时')), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** 取 Release JSON。App 内必须走原生 HTTP，WebView 的 fetch 会被 CORS 拦 */
async function fetchRelease(): Promise<Release | null> {
  if (isNative()) {
    const { CapacitorHttp } = await import('@capacitor/core');
    const res = await withTimeout(
      CapacitorHttp.get({
        url: RELEASE_API,
        headers: { Accept: 'application/vnd.github+json' },
        connectTimeout: 12000,
        readTimeout: 15000,
      }),
      18000
    );
    if (res.status >= 400) return null;
    return (typeof res.data === 'string' ? JSON.parse(res.data) : res.data) as Release;
  }
  const res = await withTimeout(
    fetch(RELEASE_API, { headers: { Accept: 'application/vnd.github+json' } }),
    18000
  );
  if (!res.ok) return null;
  return (await res.json()) as Release;
}

/** 下载一个小 JSON（version.json 本身也是 release asset） */
async function fetchJsonFromAsset(assetUrl: string): Promise<unknown> {
  if (isNative()) {
    const { CapacitorHttp } = await import('@capacitor/core');
    // 原生侧会自动跟随 302 并保留 header
    const res = await withTimeout(
      CapacitorHttp.get({
        url: assetUrl,
        headers: { ...BIN_HEADERS },
        connectTimeout: 12000,
        readTimeout: 15000,
      }),
      18000
    );
    if (res.status >= 400) throw new Error(`HTTP ${res.status}`);
    return typeof res.data === 'string' ? JSON.parse(res.data) : res.data;
  }
  const res = await withTimeout(fetch(assetUrl, { headers: { ...BIN_HEADERS } }), 18000);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

type Manifest = {
  versionCode: number;
  versionName: string;
  notes?: string;
  publishedAt?: string;
  /** 发版闸门，见 release-channel.json。老 manifest 没有这个字段，按 stable 处理 */
  stage?: 'beta' | 'stable';
  /** beta 阶段允许收到提示的 canvas user_id 白名单 */
  allow?: number[];
};

function validManifest(x: unknown): Manifest | null {
  const m = x as Manifest;
  if (!m || typeof m.versionCode !== 'number' || m.versionCode <= 0) return null;
  return m;
}

/**
 * 当前登录用户的 canvas id。
 * 直接读 Preferences 里那份 `tj.user`（nativeApi.getUser 写的），
 * 不 import nativeApi —— update.ts 会被启动路径加载，没必要为了一串数字拖进整个 HTTP 层。
 */
async function currentUserId(): Promise<number | null> {
  try {
    const { value } = await Preferences.get({ key: 'tj.user' });
    if (!value) return null;
    const u = JSON.parse(value) as { id?: number };
    return typeof u?.id === 'number' && u.id > 0 ? u.id : null;
  } catch {
    return null;
  }
}

/**
 * 这道闸门决定「要不要把新版告诉这个人」。
 *
 * - stable：谁问都说，正常全量
 * - beta：只有 allow 里的 user_id 才说；未登录（拿不到 id）一律不说，
 *   因为拿不到 id 就无法确认是不是测试者本人，宁可静默。
 */
async function allowedToSee(man: Manifest): Promise<boolean> {
  if ((man.stage ?? 'stable') !== 'beta') return true;
  const allow = Array.isArray(man.allow) ? man.allow : [];
  if (!allow.length) return false;
  const me = await currentUserId();
  return me !== null && allow.includes(me);
}

/** 把两个来源的判定收成一处，免得 Release 和兜底分支写出两套逻辑 */
async function judge(man: Manifest): Promise<Extract<UpdateCheck, { status: 'latest' | 'available' }>> {
  if (man.versionCode <= APP_VERSION_CODE) {
    return { status: 'latest', current: APP_VERSION_NAME };
  }
  if (!(await allowedToSee(man))) {
    // 静默当作已是最新：不弹框、不解释，测试版对其他人完全隐形
    return { status: 'latest', current: APP_VERSION_NAME };
  }
  return {
    status: 'available',
    info: {
      versionCode: man.versionCode,
      versionName: man.versionName,
      notes: man.notes || '',
      downloadUrl: '',
      size: 0,
      publishedAt: man.publishedAt || '',
    },
  };
}

/**
 * 检查更新。任何一步失败都只返回 error，绝不抛异常——
 * 启动时不该因为网络问题卡住整个 App。
 */
export async function checkUpdate(): Promise<UpdateCheck> {
  try {
    const release = await fetchRelease();

    // 优先用 Release 里的 version.json（CI 每次构建都重新生成，最准）
    if (release?.assets?.length) {
      const manAsset = release.assets.find((a) => a.name === 'version.json');
      const apkAsset = release.assets.find((a) => a.name === 'Jike.apk');

      let man: Manifest | null = null;
      if (manAsset) {
        try {
          man = validManifest(
            await fetchJsonFromAsset(
              `https://api.github.com/repos/${OWNER}/${REPO}/releases/assets/${manAsset.id}`
            )
          );
        } catch {
          man = null;
        }
      }

      if (man && apkAsset) {
        const verdict = await judge(man);
        if (verdict.status === 'latest') return verdict;
        return {
          ...verdict,
          info: {
            ...verdict.info,
            downloadUrl: `https://api.github.com/repos/${OWNER}/${REPO}/releases/assets/${apkAsset.id}`,
            size: apkAsset.size,
            publishedAt: man.publishedAt || release.published_at || '',
          },
        };
      }
    }

    // 兜底：仓库里那份 version.json（CDN 镜像，国内通常比 raw 快）
    for (const url of MANIFEST_FALLBACKS) {
      try {
        const man = validManifest(await fetchJsonFromAsset(url));
        if (!man) continue;
        const verdict = await judge(man);
        if (verdict.status === 'latest') return verdict;
        return {
          ...verdict,
          info: {
            ...verdict.info,
            downloadUrl: `https://github.com/${OWNER}/${REPO}/releases/latest/download/Jike.apk`,
            size: 0,
            publishedAt: man.publishedAt || '',
          },
        };
      } catch {
        continue;
      }
    }

    return { status: 'error', message: '连不上更新服务器' };
  } catch (e) {
    return { status: 'error', message: (e as Error).message || '检查更新失败' };
  }
}

/* ------------------------------ 跳过 / 记录 ------------------------------ */

export async function skippedVersion(): Promise<number> {
  const { value } = await Preferences.get({ key: K_SKIP });
  return value ? Number(value) || 0 : 0;
}

export async function skipVersion(code: number): Promise<void> {
  await Preferences.set({ key: K_SKIP, value: String(code) });
}

export async function markChecked(): Promise<void> {
  await Preferences.set({ key: K_LAST, value: String(Date.now()) });
}

export async function lastChecked(): Promise<number> {
  const { value } = await Preferences.get({ key: K_LAST });
  return value ? Number(value) || 0 : 0;
}

/* -------------------------------- 下载安装 ------------------------------- */

export function onDownloadProgress(
  cb: (d: { received: number; total: number; percent: number }) => void
): () => void {
  if (!isNative()) return () => {};
  let removed = false;
  const handle = TjUpdate.addListener('progress', cb);
  return () => {
    if (removed) return;
    removed = true;
    void handle.then((h) => h.remove());
  };
}

export async function downloadApk(info: UpdateInfo): Promise<{ path: string; size: number }> {
  if (!isNative()) throw new Error('只有 App 内支持自动更新');
  return TjUpdate.download({ url: info.downloadUrl, size: info.size });
}

export async function cancelDownload(): Promise<void> {
  if (!isNative()) return;
  try {
    await TjUpdate.cancel();
  } catch {
    /* 没在下载就算了 */
  }
}

export async function installApk(): Promise<void> {
  if (!isNative()) throw new Error('只有 App 内支持自动更新');
  await TjUpdate.install();
}

export async function canRequestInstall(): Promise<boolean> {
  if (!isNative()) return false;
  try {
    const r = await TjUpdate.canInstall();
    return r.granted;
  } catch {
    return true;
  }
}

export async function openInstallPermission(): Promise<void> {
  if (!isNative()) return;
  await TjUpdate.openInstallSettings();
}

export const isAndroid = (): boolean => Capacitor.getPlatform() === 'android';
