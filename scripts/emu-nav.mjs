import { connect, pageTarget } from './cdp.mjs';
const t = await pageTarget();
const c = await connect(t.webSocketDebuggerUrl);
await c.send('Runtime.enable');
const expr = `(()=>{
  const bar = document.querySelector('.tabbar');
  const items = bar ? [...bar.children].map((b,i)=>i+':'+b.tagName+':'+b.innerText.replace(/\\n/g,'/')) : null;
  return JSON.stringify({ items, route: location.hash, body: document.body.innerText.slice(0,60).replace(/\\n/g,' / ') });
})()`;
const r = await c.send('Runtime.evaluate', { expression: expr, returnByValue: true });
console.log(r.result?.value);
c.close();
