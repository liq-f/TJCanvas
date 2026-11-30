import { connect, pageTarget } from './cdp.mjs';
const t = await pageTarget();
const c = await connect(t.webSocketDebuggerUrl);
await c.send('Runtime.enable');
// 读缓存，注入一门只在单周（1,3,5）出现的课，验证按周过滤是否生效
const expr = `(async()=>{
  const {Preferences}=window.Capacitor.Plugins;
  const v=await Preferences.get({key:'tj.tt.122'});
  const d=JSON.parse(v.value);
  const probe={day:2,start:11,end:11,name:'__PROBE_ODD__',teacher:'T',room:'R',code:'X',raw:'',campus:0,week:0};
  d.slots.push(probe);
  d.weeks['2|11|11|__PROBE_ODD__|R']=[1,3,5];
  await Preferences.set({key:'tj.tt.122',value:JSON.stringify(d)});
  return 'injected';
})()`;
console.log((await c.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })).result?.value);
// 重载页面让它读缓存
await c.send('Page.enable');
await c.send('Page.reload');
await new Promise(r=>setTimeout(r,4000));
const q = `(async()=>{const names=[...document.querySelectorAll('.tt-course-name')].map(e=>e.innerText);return JSON.stringify({week:document.querySelector('.tt-title')?.innerText, probe:names.includes('__PROBE_ODD__')});})()`;
let r = await c.send('Runtime.evaluate', { expression: q, awaitPromise: true, returnByValue: true });
console.log('week11(odd? no, 11 is odd):', r.result?.value);
for (let i=0;i<1;i++) { await c.send('Runtime.evaluate', { expression: `document.querySelectorAll('.tt-nav')[1].click()`, returnByValue: true }); }
await new Promise(r=>setTimeout(r,600));
r = await c.send('Runtime.evaluate', { expression: q, awaitPromise: true, returnByValue: true });
console.log('week12(even, should hide):', r.result?.value);
c.close();
