import { chromium } from 'playwright-core';
const CHROME = 'C:/Users/李权峰/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe';
const b = await chromium.launch({ executablePath: CHROME, headless: true });
const errs = [];
// desktop
const d = await b.newContext({ viewport:{width:1440,height:940}, deviceScaleFactor:2 });
const dp = await d.newPage();
dp.on('pageerror', e=>errs.push('desktop: '+e));
for (const [route,name] of [['timetable','d-timetable'],['grades','d-grades'],['settings','d-settings']]) {
  await dp.goto(`http://127.0.0.1:5300/#/${route}`, { waitUntil:'networkidle' });
  await dp.waitForTimeout(700);
  await dp.screenshot({ path:`shots/v3/${name}.png` });
}
// mobile
const m = await b.newContext({ viewport:{width:390,height:844}, isMobile:true, hasTouch:true, deviceScaleFactor:3, userAgent:'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36' });
const mp = await m.newPage();
mp.on('pageerror', e=>errs.push('mobile: '+e));
for (const [route,name] of [['timetable','m-timetable'],['grades','m-grades'],['home','m-home']]) {
  await mp.goto(`http://127.0.0.1:5300/#/${route}`, { waitUntil:'networkidle' });
  await mp.waitForTimeout(700);
  await mp.screenshot({ path:`shots/v3/${name}.png` });
}
await b.close();
console.log('errors:', errs);
