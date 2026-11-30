// 为小红书卡片截取 App 各页面（移动端视口，2x）
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const CHROME = [
  'C:/Users/李权峰/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find((p) => fs.existsSync(p));

const BASE = 'http://127.0.0.1:5300';
const OUT = process.argv[2] || 'shots/card';
fs.mkdirSync(OUT, { recursive: true });

const routes = [
  ['01-timetable', '#/timetable'],
  ['02-home', '#/home'],
  ['03-courses', '#/courses'],
  ['05-announce', '#/announce'],
  ['06-grades', '#/grades'],
  ['07-replay', '#/replay'],
  ['08-settings', '#/settings'],
];

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const ctx = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  locale: 'zh-CN',
  userAgent:
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/151.0.0.0 Mobile Safari/537.36',
});
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('pageerror', (e) => errors.push(String(e)));

for (const [name, hash] of routes) {
  await page.goto(`${BASE}/${hash}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(900);
  await page.screenshot({ path: path.join(OUT, `${name}.png`) });
  console.log('shot', name);
}

// 课程详情：点第一张课程卡
await page.goto(`${BASE}/#/courses`, { waitUntil: 'networkidle' });
await page.waitForTimeout(700);
const card = page.locator('.course-card').first();
if (await card.count()) {
  await card.click();
  await page.waitForTimeout(1000);
  await page.screenshot({ path: path.join(OUT, '04-course-detail.png') });
  console.log('shot 04-course-detail');
} else {
  console.log('no .course-card found');
}

if (errors.length) console.log('CONSOLE ERRORS:\n' + [...new Set(errors)].join('\n'));
else console.log('no console errors');

await browser.close();
