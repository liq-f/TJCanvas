import { chromium } from 'playwright-core';
const CHROME = 'C:/Users/李权峰/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe';
const b = await chromium.launch({ executablePath: CHROME, headless: true });
const ctx = await b.newContext({ viewport:{width:390,height:844}, isMobile:true, hasTouch:true, deviceScaleFactor:2 });
const p = await ctx.newPage();
await p.goto('http://127.0.0.1:5300/#/courses', { waitUntil:'networkidle' });
await p.locator('.course-card').first().click();
await p.waitForTimeout(900);
const info = await p.evaluate(()=>{
  const tabs=[...document.querySelectorAll('.tabs .tab')];
  const bar=document.querySelector('.tabs');
  return {
    barRect: bar.getBoundingClientRect().toJSON(),
    scrollW: bar.scrollWidth, clientW: bar.clientWidth,
    tabs: tabs.map(t=>({t:t.textContent, r:t.getBoundingClientRect().toJSON(), h:t.getBoundingClientRect().height})),
  };
});
console.log(JSON.stringify(info,null,1));
await p.locator('.tabs').screenshot({ path:'shots/v2/_tabs_only.png' });
await b.close();
