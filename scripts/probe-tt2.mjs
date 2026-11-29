import { chromium } from 'playwright-core';
const CHROME = 'C:/Users/李权峰/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe';
const b = await chromium.launch({ executablePath: CHROME, headless: true });
const ctx = await b.newContext({ viewport:{width:390,height:844}, isMobile:true, hasTouch:true, deviceScaleFactor:3 });
const p = await ctx.newPage();
const slots=[], weeks={};
const push=(day,start,end,name,room,teacher,ws)=>{const k=`${day}|${start}|${end}|${name}|${room}`;slots.push({day,start,end,name,teacher,room,code:'',raw:'',campus:0,week:0});weeks[k]=ws;};
push(1,1,2,'高等数学(A)上','四平路 一教101','张伟',Array.from({length:16},(_,i)=>i+1));
push(3,1,2,'高等数学(A)上','四平路 一教101','张伟',Array.from({length:16},(_,i)=>i+1));
push(2,3,4,'大学物理','四平路 物理馆302','李宏强',Array.from({length:16},(_,i)=>i+1));
push(1,5,6,'Python光子学模拟','嘉定 电信楼B201','张众',Array.from({length:16},(_,i)=>i+1));
push(5,5,6,'量子力学','四平路 物理馆201','陈宇翱',[9,10,11,12,13,14,15,16]);
const nodes=Array.from({length:12},(_,i)=>({node:i+1,begin:`${String(8+i).padStart(2,'0')}:00`,end:`${String(8+i).padStart(2,'0')}:45`}));
const calendar={id:122,year:2026,term:1,beginDay:0,endDay:0,weekNum:16,teachingWeekStart:1,teachingWeekEnd:16,currentWeek:12};
await p.route('**/api/jw/status', r=>r.fulfill({json:{token:true}}));
await p.route('**/api/jw/calendar', r=>r.fulfill({json:calendar}));
await p.route('**/api/jw/nodes/*', r=>r.fulfill({json:nodes}));
await p.route('**/api/jw/timetable*', r=>r.fulfill({json:{source:'semester',slots,weeks}}));
await p.goto('http://127.0.0.1:5300/#/timetable',{waitUntil:'networkidle'});
await p.waitForTimeout(1000);
const info = await p.evaluate(()=>{
  const wrap=document.querySelector('.tt-wrap');
  const grid=document.querySelector('.tt-grid');
  const course=document.querySelector('.tt-course');
  const dow=document.querySelector('.tt-dow');
  const cs=getComputedStyle(grid);
  return {
    wrap:{w:wrap.clientWidth, sw:wrap.scrollWidth, sh:wrap.scrollHeight},
    grid:{w:grid.clientWidth, sw:grid.scrollWidth, cols:cs.gridTemplateColumns, rows:cs.gridTemplateRows},
    course:course?course.getBoundingClientRect().toJSON():null,
    courseStyle: course?{fs:getComputedStyle(course.querySelector('.tt-course-name')).fontSize, pad:getComputedStyle(course).padding}:null,
    dow:dow.getBoundingClientRect().toJSON(),
    viewport:{w:innerWidth},
  };
});
console.log(JSON.stringify(info,null,1));
await b.close();
