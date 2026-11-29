import { connect, pageTarget } from './cdp.mjs';
const t = await pageTarget();
const c = await connect(t.webSocketDebuggerUrl);
await c.send('Runtime.enable');
const week = process.argv[2] || '13';
const expr = `(async()=>{
  const btns=[...document.querySelectorAll('.tt-nav')];
  // 直接改 hash 不行，改用按钮翻页：先回到本周再翻
  const today=document.querySelector('.tt-today'); if(today) today.click();
  await new Promise(r=>setTimeout(r,300));
  const cur=document.querySelector('.tt-title')?.innerText||'';
  return cur;
})()`;
let r = await c.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
console.log('start:', r.result?.value);
const target = Number(week);
const cur = Number((r.result?.value||'').match(/第 (\d+) 周/)?.[1] || 11);
const delta = target - cur;
const sel = delta > 0 ? '.tt-nav:last-of-type' : '.tt-nav';
const clicks = Math.abs(delta);
for (let i=0;i<clicks;i++) {
  await c.send('Runtime.evaluate', { expression: `document.querySelectorAll('.tt-nav')[${delta>0?1:0}].click()`, returnByValue: true });
  await new Promise(r=>setTimeout(r,120));
}
await new Promise(r=>setTimeout(r,400));
r = await c.send('Runtime.evaluate', { expression: `JSON.stringify({title:document.querySelector('.tt-title')?.innerText, names:[...document.querySelectorAll('.tt-course-name')].map(e=>e.innerText), empty:document.querySelector('.tt-empty')?.innerText||null})`, returnByValue: true });
console.log(r.result?.value);
c.close();
