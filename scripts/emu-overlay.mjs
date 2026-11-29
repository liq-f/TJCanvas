import { connect, pageTarget } from './cdp.mjs';
const t = await pageTarget();
const c = await connect(t.webSocketDebuggerUrl);
await c.send('Runtime.enable');
const expr = `(()=>{
  const o = document.querySelector('.overlay');
  return JSON.stringify({
    overlay: o ? o.innerText.replace(/\\n+/g,' | ').slice(0,500) : null,
    rows: document.querySelectorAll('.parse-row').length,
  });
})()`;
const r = await c.send('Runtime.evaluate', { expression: expr, returnByValue: true });
console.log(r.result?.value);
c.close();
