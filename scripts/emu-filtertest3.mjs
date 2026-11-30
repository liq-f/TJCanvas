import { connect, pageTarget } from './cdp.mjs';
const t = await pageTarget();
const c = await connect(t.webSocketDebuggerUrl);
await c.send('Runtime.enable');
const q = `JSON.stringify({hash:location.hash, title:(document.querySelector('.tt-title')||{}).innerText||null, probe:[...document.querySelectorAll('.tt-course-name')].map(e=>e.innerText).filter(n=>n.indexOf('PROBE')>=0)})`;
let r = await c.send('Runtime.evaluate', { expression: q, returnByValue: true });
console.log('now:', r.result?.value);
// 跳到课表
await c.send('Runtime.evaluate', { expression: `location.hash='#/timetable'`, returnByValue: true });
await new Promise(r=>setTimeout(r,5000));
r = await c.send('Runtime.evaluate', { expression: q, returnByValue: true });
console.log('week?:', r.result?.value);
await c.send('Runtime.evaluate', { expression: `document.querySelectorAll('.tt-nav')[1].click()`, returnByValue: true });
await new Promise(r=>setTimeout(r,700));
r = await c.send('Runtime.evaluate', { expression: q, returnByValue: true });
console.log('next:', r.result?.value);
c.close();
