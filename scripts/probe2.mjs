import { chromium } from 'playwright-core';
const CHROME = 'C:/Users/李权峰/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe';
const b = await chromium.launch({ executablePath: CHROME, headless: true });
const ctx = await b.newContext({ viewport:{width:390,height:844}, isMobile:true, hasTouch:true, deviceScaleFactor:2 });
const p = await ctx.newPage();
const errs=[]; p.on('pageerror',e=>errs.push(String(e)));
await p.goto('http://127.0.0.1:5300/#/grades', { waitUntil:'networkidle' });
// add two rows
await p.getByRole('button',{name:/添加第一门课/}).click();
await p.waitForTimeout(300);
await p.getByRole('button',{name:/添加课程/}).click();
await p.waitForTimeout(300);
const inputs = p.locator('.gc-input');
console.log('inputs', await inputs.count());
// name 0, credits 1, score 2 ; then 3,4,5
await inputs.nth(0).fill('高等数学');
await inputs.nth(1).fill('5');
await inputs.nth(2).fill('92');
await inputs.nth(3).fill('大学物理');
await inputs.nth(4).fill('4');
await inputs.nth(5).fill('78');
await p.waitForTimeout(600);
await p.screenshot({ path:'shots/v2/m-grades-filled.png' });
console.log(await p.evaluate(()=>document.querySelector('.gpa-value')?.textContent));
await b.close();
console.log('errs', errs);
