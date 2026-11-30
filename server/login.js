import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { saveConfig, getConfig, clearAuth } from './store.js';
import { verifyToken, CANVAS_BASE } from './canvas.js';

const CANDIDATE_CHROME = [
  path.join(os.homedir(), 'AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe'),
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
];

export function findBrowser() {
  for (const p of CANDIDATE_CHROME) {
    try {
      if (fs.existsSync(p)) return p;
    } catch {
      /* ignore */
    }
  }
  return null;
}

let loginState = { running: false, status: 'idle', message: '' };

export function getLoginState() {
  return { ...loginState };
}

/**
 * 打开系统浏览器让用户走 iam.tongji.edu.cn 的 SSO，
 * 登录成功回到 Canvas 后抓取 Cookie 存下来。
 */
export async function startCookieLogin() {
  if (loginState.running) return getLoginState();

  const exe = findBrowser();
  if (!exe) throw new Error('未找到可用的浏览器，请安装 Chrome / Edge');

  loginState = { running: true, status: 'launching', message: '正在启动浏览器…' };

  (async () => {
    let browser;
    try {
      browser = await chromium.launch({
        executablePath: exe,
        headless: false,
        args: ['--window-size=1200,860', '--disable-blink-features=AutomationControlled'],
      });
      const ctx = await browser.newContext({
        viewport: { width: 1180, height: 800 },
        locale: 'zh-CN',
        timezoneId: 'Asia/Shanghai',
      });
      const page = await ctx.newPage();

      loginState = {
        running: true,
        status: 'waiting',
        message: '请在浏览器窗口中完成统一身份认证登录',
      };

      await page.goto(`${CANVAS_BASE}/`, { waitUntil: 'domcontentloaded', timeout: 60_000 });

      // 轮询：登录成功后 Canvas 首页会带 dashboard 元素
      const deadline = Date.now() + 5 * 60_000;
      let ok = false;
      while (Date.now() < deadline) {
        await page.waitForTimeout(1500);
        const url = page.url();
        if (url.startsWith(CANVAS_BASE) && !url.includes('/login')) {
          const loggedIn = await page
            .evaluate(async () => {
              try {
                const r = await fetch('/api/v1/users/self', {
                  headers: { Accept: 'application/json' },
                  credentials: 'include',
                });
                return r.ok;
              } catch {
                return false;
              }
            })
            .catch(() => false);
          if (loggedIn) {
            ok = true;
            break;
          }
        }
      }

      if (!ok) {
        loginState = { running: false, status: 'timeout', message: '登录超时，请重试' };
        await browser.close();
        return;
      }

      const state = await ctx.storageState();
      const cookies = state.cookies.filter(
        (c) => c.domain.includes('tongji.edu.cn') || c.domain.includes('canvas')
      );
      const csrf = cookies.find((c) => c.name === '_csrf_token');

      let user = null;
      try {
        const r = await page.evaluate(async () => {
          const res = await fetch('/api/v1/users/self', {
            headers: { Accept: 'application/json' },
            credentials: 'include',
          });
          return res.ok ? res.json() : null;
        });
        user = r;
      } catch {
        /* ignore */
      }

      saveConfig({
        mode: 'cookie',
        cookies: { cookies },
        csrf: csrf ? decodeURIComponent(csrf.value) : '',
        user: user ? { id: user.id, name: user.name, short_name: user.short_name } : null,
        token: '',
      });

      loginState = { running: false, status: 'ok', message: '登录成功' };
      await browser.close();
    } catch (err) {
      loginState = {
        running: false,
        status: 'error',
        message: (err && err.message) || '登录失败',
      };
      try {
        if (browser) await browser.close();
      } catch {
        /* ignore */
      }
    }
  })();

  return getLoginState();
}

/** 使用个人访问令牌登录（Canvas → 账户 → 设置 → 新建访问令牌） */
export async function loginWithToken(token) {
  const clean = String(token || '').trim();
  if (!clean) throw new Error('Token 不能为空');
  const user = await verifyToken(clean);
  saveConfig({
    mode: 'token',
    token: clean,
    cookies: null,
    user: { id: user.id, name: user.name, short_name: user.short_name },
  });
  return { ok: true, user: { name: user.name, short_name: user.short_name } };
}

export function logout() {
  clearAuth();
  return { ok: true };
}

/* --------------------------- 教务处（1.tongji）登录 --------------------------- */

let jwLoginState = { running: false, status: 'idle', message: '' };

export function getJwLoginState() {
  return { ...jwLoginState };
}

/**
 * 打开浏览器让用户走一次 1.tongji 的 SSO，然后把前端写入 sessionStorage 的
 * sessionid 读出来（它就是官方前端放在 X-Token 头里的值），连同 Cookie 一起存下。
 */
export async function startJwLogin() {
  if (jwLoginState.running) return getJwLoginState();
  const exe = findBrowser();
  if (!exe) throw new Error('未找到可用的浏览器，请安装 Chrome / Edge');

  jwLoginState = { running: true, status: 'launching', message: '正在启动浏览器…' };

  (async () => {
    let browser;
    try {
      browser = await chromium.launch({
        executablePath: exe,
        headless: false,
        args: ['--window-size=1200,860', '--disable-blink-features=AutomationControlled'],
      });
      const ctx = await browser.newContext({
        viewport: { width: 1180, height: 800 },
        locale: 'zh-CN',
        timezoneId: 'Asia/Shanghai',
      });
      const page = await ctx.newPage();
      jwLoginState = {
        running: true,
        status: 'waiting',
        message: '请在浏览器窗口中完成统一身份认证登录',
      };

      await page.goto('https://1.tongji.edu.cn/', { waitUntil: 'domcontentloaded', timeout: 60_000 });

      const deadline = Date.now() + 5 * 60_000;
      let token = '';
      while (Date.now() < deadline) {
        await page.waitForTimeout(1500);
        token = await page
          .evaluate(() => {
            try {
              return sessionStorage.getItem('sessionid') || localStorage.getItem('sessionid') || '';
            } catch {
              return '';
            }
          })
          .catch(() => '');
        if (token) break;
      }

      if (!token) {
        jwLoginState = { running: false, status: 'timeout', message: '登录超时，请重试' };
        await browser.close();
        return;
      }

      const state = await ctx.storageState();
      const cookies = state.cookies
        .filter((c) => c.domain.includes('1.tongji.edu.cn'))
        .map((c) => `${c.name}=${c.value}`)
        .join('; ');

      const { jw } = await import('./jw.js');
      jw.save({ token, cookie: cookies });

      jwLoginState = { running: false, status: 'ok', message: '教务处登录成功' };
      await browser.close();
    } catch (err) {
      jwLoginState = {
        running: false,
        status: 'error',
        message: (err && err.message) || '登录失败',
      };
      try {
        if (browser) await browser.close();
      } catch {
        /* ignore */
      }
    }
  })();

  return getJwLoginState();
}

export { getConfig };
