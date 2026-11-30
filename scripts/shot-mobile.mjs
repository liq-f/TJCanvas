import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const CHROME = 'C:/Users/李权峰/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe';
const BASE = 'http://127.0.0.1:5300';
const OUT = 'shots/mobile';

fs.mkdirSync(OUT, { recursive: true });

const routes = [
  ['home', '#/'],
  ['courses', '#/courses'],
  ['grades', '#/grades'],
  ['calendar', '#/calendar'],
  ['replay', '#/replay'],
  ['settings', '#/settings'],
];

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const ctx = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  userAgent:
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/151.0.0.0 Mobile Safari/537.36',
});
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});
page.on('pageerror', (e) => errors.push(String(e)));

for (const [name, hash] of routes) {
  await page.goto(`${BASE}/${hash}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(700);
  await page.screenshot({ path: path.join(OUT, `${name}.png`) });
  console.log('shot', name);
}

// 课程详情
await page.goto(`${BASE}/#/courses`, { waitUntil: 'networkidle' });
await page.waitForTimeout(400);
const card = page.locator('.course-card').first();
if (await card.count()) {
  await card.click();
  await page.waitForTimeout(700);
  await page.screenshot({ path: path.join(OUT, 'course-detail.png') });
  console.log('shot course-detail');
}

// 登录弹窗
await page.goto(`${BASE}/#/`, { waitUntil: 'networkidle' });
await page.waitForTimeout(400);
const loginBtn = page.getByRole('button', { name: /登录/ }).first();
if (await loginBtn.count()) {
  await loginBtn.click();
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(OUT, 'login.png') });
  console.log('shot login');
}

console.log('--- console errors ---');
console.log(errors.slice(0, 20).join('\n') || '(none)');

await browser.close();
