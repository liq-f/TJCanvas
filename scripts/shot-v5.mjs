import { chromium } from 'playwright-core';
const CHROME = 'C:/Users/李权峰/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe';
const b = await chromium.launch({ executablePath: CHROME, headless: true });
const errs=[];
const m = await b.newContext({ viewport:{width:390,height:844}, isMobile:true, hasTouch:true, deviceScaleFactor:3 });
const p = await m.newPage();
p.on('pageerror', e=>errs.push(String(e)));
await p.goto('http://127.0.0.1:5300/#/home', { waitUntil:'networkidle' });
await p.waitForTimeout(600);
// open login modal via banner
const btn = await p.$('text=立即登录');
if (btn) { await btn.click(); await p.waitForTimeout(700); }
await p.screenshot({ path:'shots/v3/m-login.png' });
await b.close();
console.log('errors:', errs);
