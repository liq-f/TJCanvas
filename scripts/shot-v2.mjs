import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const CHROME = 'C:/Users/李权峰/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe';
const BASE = 'http://127.0.0.1:5300';
const OUT = 'shots/v2';

fs.mkdirSync(OUT, { recursive: true });

const routes = [
  ['home', '#/'],
  ['grades', '#/grades'],
  ['timetable', '#/timetable'],
  ['courses', '#/courses'],
  ['calendar', '#/calendar'],
  ['settings', '#/settings'],
];

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const errors = [];

// 手机
const m = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  userAgent:
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/151.0.0.0 Mobile Safari/537.36',
});
const mp = await m.newPage();
mp.on('console', (x) => x.type() === 'error' && errors.push('[m] ' + x.text()));
mp.on('pageerror', (e) => errors.push('[m] ' + String(e)));

for (const [name, hash] of routes) {
  await mp.goto(`${BASE}/${hash}`, { waitUntil: 'networkidle' });
  await mp.waitForTimeout(700);
  await mp.screenshot({ path: path.join(OUT, `m-${name}.png`) });
}

// 课程详情 + 成绩 tab
await mp.goto(`${BASE}/#/courses`, { waitUntil: 'networkidle' });
await mp.waitForTimeout(400);
const card = mp.locator('.course-card').first();
if (await card.count()) {
  await card.click();
  await mp.waitForTimeout(800);
  await mp.screenshot({ path: path.join(OUT, 'm-course-detail.png') });
  const st = mp.getByRole('button', { name: /成绩/ }).first();
  if (await st.count()) {
    await st.click();
    await mp.waitForTimeout(600);
    await mp.screenshot({ path: path.join(OUT, 'm-course-score.png') });
  }
}

// 桌面
const d = await browser.newContext({ viewport: { width: 1440, height: 940 }, deviceScaleFactor: 2 });
const dp = await d.newPage();
dp.on('console', (x) => x.type() === 'error' && errors.push('[d] ' + x.text()));
dp.on('pageerror', (e) => errors.push('[d] ' + String(e)));
for (const [name, hash] of routes) {
  await dp.goto(`${BASE}/${hash}`, { waitUntil: 'networkidle' });
  await dp.waitForTimeout(600);
  await dp.screenshot({ path: path.join(OUT, `d-${name}.png`) });
}

await browser.close();
console.log('errors:', JSON.stringify(errors, null, 1));
