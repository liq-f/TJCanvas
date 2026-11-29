import { chromium } from 'playwright-core';
const CHROME = 'C:/Users/李权峰/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe';
const b = await chromium.launch({ executablePath: CHROME, headless: true });

const slots = [];
const weeks = {};
const push = (day, start, end, name, room, teacher, ws) => {
  const k = `${day}|${start}|${end}|${name}|${room}`;
  slots.push({ day, start, end, name, teacher, room, code: '', raw: '', campus: 0, week: 0 });
  weeks[k] = ws;
};
push(1,1,2,'高等数学(A)上','四平路 一教101','张伟',Array.from({length:16},(_,i)=>i+1));
push(3,1,2,'高等数学(A)上','四平路 一教101','张伟',Array.from({length:16},(_,i)=>i+1));
push(2,3,4,'大学物理','四平路 物理馆302','李宏强',Array.from({length:16},(_,i)=>i+1));
push(4,3,4,'大学物理','四平路 物理馆302','李宏强',Array.from({length:16},(_,i)=>i+1));
push(1,5,6,'Python光子学模拟','嘉定 电信楼B201','张众',[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16]);
push(3,5,6,'信号与系统','嘉定 电信楼A305','王中元',[1,2,3,4,5,6,7,8]);
push(5,5,6,'量子力学','四平路 物理馆201','陈宇翱',[9,10,11,12,13,14,15,16]);
push(2,7,8,'中国近现代史纲要','四平路 综合楼401','赵明',[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16]);
push(4,7,8,'大学物理实验','四平路 实验楼105','刘要稳',[2,3,4,5,6,7,8,9,10,11,12,13,14,15]);
push(5,1,2,'体育（羽毛球）','四平路 体育馆','—',[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16]);

const nodes = Array.from({length:12},(_,i)=>({node:i+1,begin:`${String(8+i).padStart(2,'0')}:00`,end:`${String(8+i).padStart(2,'0')}:45`}));
const calendar = { id: 122, year: 2026, term: 1, beginDay: 0, endDay: 0, weekNum: 16, teachingWeekStart: 1, teachingWeekEnd: 16, currentWeek: 12 };

async function run(ctxOpts, prefix) {
  const ctx = await b.newContext(ctxOpts);
  const p = await ctx.newPage();
  const errs=[]; p.on('pageerror',e=>errs.push(String(e)));
  await p.route('**/api/jw/status', r => r.fulfill({ json: { token: true, savedAt: Date.now() } }));
  await p.route('**/api/jw/calendar', r => r.fulfill({ json: calendar }));
  await p.route('**/api/jw/nodes/*', r => r.fulfill({ json: nodes }));
  await p.route('**/api/jw/timetable*', r => r.fulfill({ json: { source:'semester', slots, weeks } }));
  await p.goto('http://127.0.0.1:5300/#/timetable', { waitUntil:'networkidle' });
  await p.waitForTimeout(1200);
  await p.screenshot({ path:`shots/v3/${prefix}-tt-filled.png` });
  const cols = await p.evaluate(() => [...document.querySelectorAll('.tt-course')].map(e => [e.querySelector('.tt-course-name')?.textContent, (e.getAttribute('style')||'').match(/background: ([^;]+)/)?.[1], e.getAttribute('data-ci')]));
  console.log(prefix, 'errs', errs, JSON.stringify(cols));
  await ctx.close();
}

await run({ viewport:{width:1440,height:940}, deviceScaleFactor:2 }, 'd');
await run({ viewport:{width:390,height:844}, isMobile:true, hasTouch:true, deviceScaleFactor:3 }, 'm');
await b.close();
