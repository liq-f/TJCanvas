import { chromium } from 'playwright-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const exe = [
  path.join(os.homedir(), 'AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe'),
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find((p) => fs.existsSync(p));

const route = process.argv[2] || '#/replay';
const waitMs = Number(process.argv[3] || 9000);
const out = process.argv[4] || 'shots/replay-tip.png';

const browser = await chromium.launch({ executablePath: exe, headless: true });
const ctx = await browser.newContext({
  viewport: { width: 1440, height: 940 },
  deviceScaleFactor: 2,
  locale: 'zh-CN',
});
const page = await ctx.newPage();
await page.goto(`http://127.0.0.1:5300/${route}`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(waitMs);
await page.screenshot({ path: out });
console.log('shot', out);
await browser.close();
