/**
 * 同济统一身份认证（原生层）。
 *
 * Android 侧有一个自写的 Capacitor 插件 `TjAuth`：
 *  - 用隐藏 WebView 跑完整的 IAM 登录流程（多跳跳转、验证码、二次认证都能应付）
 *  - 登录后把 Canvas / 录课 / 教务处 的 Cookie 全部读出来交给 JS
 *  - 学号密码用 AndroidKeyStore 的 AES-GCM 加密后存在 SharedPreferences，不出设备
 *
 * 浏览器（桌面端）里没有这个插件，调用会抛错，调用方需要先判断 isNative()。
 */
import { registerPlugin, Capacitor } from '@capacitor/core';

export type CookieMap = Record<string, string>;

export interface TjAuthPlugin {
  saveCredentials(o: { username: string; password: string }): Promise<{ saved: boolean }>;
  loadCredentials(): Promise<{ username: string; password: string }>;
  clearCredentials(): Promise<{ cleared: boolean }>;
  login(o: { username: string; password: string }): Promise<{ ok: boolean; cookies: CookieMap }>;
  session(): Promise<{ cookies: CookieMap; canvas: boolean }>;
  warmup(o: { url: string }): Promise<{ cookies: CookieMap }>;
  logout(): Promise<{ ok: boolean }>;
  /** 打开一次教务处首页，让页面自己换出 sessionid，再读回来当 X-Token */
  jwLogin(): Promise<{ token: string; cached: boolean }>;
  /** 读缓存的教务处令牌（不发起网络请求） */
  jwToken(): Promise<{ token: string; cached: boolean }>;
  clearJwToken(): Promise<{ ok: boolean }>;
  /**
   * 在 App 内用 WebView 打开同济页面（录课回看等）。
   * 与隐藏登录 WebView 共用 CookieManager，打开时已带着 SSO 会话，
   * 会话过期会自动用保险箱凭据重新登录。
   */
  openWeb(o: { url: string; title?: string }): Promise<{ opened: boolean }>;
}

const TjAuth = registerPlugin<TjAuthPlugin>('TjAuth');

export const CANVAS_ORIGIN = 'https://canvas.tongji.edu.cn/';
export const LOOK_ORIGIN = 'https://look.tongji.edu.cn/';
export const JW_ORIGIN = 'https://1.tongji.edu.cn/';
export const IAM_ORIGIN = 'https://iam.tongji.edu.cn/';

export function authAvailable(): boolean {
  return Capacitor.isNativePlatform();
}

export const tjAuth = TjAuth;

/** 把 CookieMap 里某个站点的 cookie 拼成 Cookie 请求头 */
export function cookieHeader(cookies: CookieMap | null, origin: string): string {
  if (!cookies) return '';
  return cookies[origin] || '';
}
