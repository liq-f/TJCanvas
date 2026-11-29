import { connect, pageTarget } from './cdp.mjs';
const t = await pageTarget();
const c = await connect(t.webSocketDebuggerUrl);
await c.send('Runtime.enable');
const expr = `(()=>{
  const cards = [...document.querySelectorAll('.card')].map(c=>c.innerText.slice(0,80).replace(/\\n/g,' / '));
  const modals = [...document.querySelectorAll('[class*=modal],[class*=sheet],[class*=paste],[class*=parse]')].map(m=>m.className+':'+m.innerText.slice(0,60).replace(/\\n/g,' / '));
  return JSON.stringify({cards, modals, tail: document.body.innerText.slice(-400).replace(/\\n/g,' / ')});
})()`;
const r = await c.send('Runtime.evaluate', { expression: expr, returnByValue: true });
console.log(r.result?.value);
c.close();
