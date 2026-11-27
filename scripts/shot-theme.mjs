import { chromium } from 'playwright-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const exe = [
  path.join(os.homedir(), 'AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe'),
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find((p) => fs.existsSync(p));

const browser = await chromium.launch({ executablePath: exe, headless: true });

async function shot({ theme, width, height, route, out }) {
  const ctx = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 2,
    locale: 'zh-CN',
    colorScheme: theme === 'dark' ? 'dark' : 'light',
  });
  const page = await ctx.newPage();
  await page.goto(`http://127.0.0.1:5300/${route}`, { waitUntil: 'networkidle' });
  // 通过设置接口切主题更真实，这里直接设置 DOM 属性
  await page.evaluate((t) => {
    document.documentElement.dataset.theme = t;
  }, theme);
  await page.waitForTimeout(800);
  await page.screenshot({ path: out });
  console.log('shot', out);
  await ctx.close();
}

await shot({ theme: 'dark', width: 1440, height: 940, route: '#/', out: 'shots/dark-home.png' });
await shot({ theme: 'dark', width: 1440, height: 940, route: '#/courses', out: 'shots/dark-courses.png' });
await shot({ theme: 'light', width: 900, height: 1000, route: '#/', out: 'shots/narrow-home.png' });
await shot({ theme: 'light', width: 900, height: 1000, route: '#/calendar', out: 'shots/narrow-calendar.png' });

await browser.close();
