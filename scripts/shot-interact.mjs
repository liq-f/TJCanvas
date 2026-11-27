import { chromium } from 'playwright-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const exe = [
  path.join(os.homedir(), 'AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe'),
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find((p) => fs.existsSync(p));

const browser = await chromium.launch({ executablePath: exe, headless: true });
const ctx = await browser.newContext({
  viewport: { width: 1440, height: 940 },
  deviceScaleFactor: 2,
  locale: 'zh-CN',
});
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));

fs.mkdirSync('shots', { recursive: true });

// 1) 登录弹窗
await page.goto('http://127.0.0.1:5300/#/', { waitUntil: 'networkidle' });
await page.waitForTimeout(600);
await page.getByText('立即登录').first().click();
await page.waitForTimeout(500);
await page.screenshot({ path: 'shots/i-login.png' });
console.log('shot i-login');

// 切到令牌 tab
await page.getByText('访问令牌').first().click();
await page.waitForTimeout(400);
await page.screenshot({ path: 'shots/i-login-token.png' });
console.log('shot i-login-token');

// 关闭
await page.keyboard.press('Escape');
await page.waitForTimeout(400);

// 2) 作业详情弹窗
const item = page.locator('.ddl-item').first();
await item.click();
await page.waitForTimeout(600);
await page.screenshot({ path: 'shots/i-assignment.png' });
console.log('shot i-assignment');
await page.keyboard.press('Escape');
await page.waitForTimeout(400);

// 3) 课程详情各 tab
await page.goto('http://127.0.0.1:5300/#/course/5000281001101', { waitUntil: 'networkidle' });
await page.waitForTimeout(600);
for (const [label, name] of [
  ['通知', 'i-course-ann'],
  ['文件', 'i-course-files'],
  ['录课回看', 'i-course-replay'],
]) {
  await page.getByRole('button', { name: label }).first().click();
  await page.waitForTimeout(450);
  await page.screenshot({ path: `shots/${name}.png` });
  console.log('shot', name);
}

// 4) 设置页
await page.goto('http://127.0.0.1:5300/#/settings', { waitUntil: 'networkidle' });
await page.waitForTimeout(600);
await page.screenshot({ path: 'shots/i-settings.png' });
console.log('shot i-settings');

if (errors.length) console.log('PAGE ERRORS:\n' + [...new Set(errors)].join('\n'));
else console.log('no page errors');

await browser.close();
