import { chromium } from 'playwright-core';
const CHROME = 'C:/Users/李权峰/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe';
const b = await chromium.launch({ executablePath: CHROME, headless: true });
const ctx = await b.newContext({ viewport:{width:390,height:844}, isMobile:true, hasTouch:true, deviceScaleFactor:3 });
const p = await ctx.newPage();
await p.goto('http://127.0.0.1:5300/#/grades', { waitUntil:'networkidle' });
await p.waitForTimeout(500);
console.log(await p.evaluate(() => {
  const a = document.activeElement;
  return {
    tag: a?.tagName,
    cls: a?.className,
    fv: a?.matches?.(':focus-visible'),
    outline: a ? getComputedStyle(a).outline : null,
    heroCols: getComputedStyle(document.querySelector('.grade-hero')).gridTemplateColumns,
    heroW: document.querySelector('.grade-hero').getBoundingClientRect().width,
    docW: document.documentElement.clientWidth,
    scrollW: document.documentElement.scrollWidth,
  };
}));
await b.close();
