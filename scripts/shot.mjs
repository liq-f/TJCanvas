import { chromium } from 'playwright-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const exe = [
  path.join(os.homedir(), 'AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe'),
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find((p) => fs.existsSync(p));

const routes = process.argv.slice(2);
const targets = routes.length
  ? routes
  : ['#/', '#/courses', '#/grades', '#/calendar', '#/replay', '#/settings', '#/course/5000281001101'];

const browser = await chromium.launch({ executablePath: exe, headless: true });
const ctx = await browser.newContext({
  viewport: { width: 1440, height: 940 },
  deviceScaleFactor: 2,
  locale: 'zh-CN',
});
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});
page.on('pageerror', (e) => errors.push(String(e)));

fs.mkdirSync('shots', { recursive: true });

for (const r of targets) {
  await page.goto(`http://127.0.0.1:5300/${r}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(700);
  const name = r.replace(/[#/]/g, '_').replace(/^_+/, '') || 'home';
  const file = `shots/${name}.png`;
  await page.screenshot({ path: file, fullPage: false });
  console.log('shot', file);
}

if (errors.length) console.log('CONSOLE ERRORS:\n' + [...new Set(errors)].join('\n'));
else console.log('no console errors');

await browser.close();
