import { connect, pageTarget } from './cdp.mjs';
const t = await pageTarget();
const c = await connect(t.webSocketDebuggerUrl);
await c.send('Runtime.enable');
const expr = `JSON.stringify([...document.querySelectorAll('button')].map(b => ({ t: (b.innerText||'').trim().slice(0,12), c: b.className.slice(0,30), r: (()=>{const x=b.getBoundingClientRect();return [Math.round(x.x+x.width/2), Math.round(x.y+x.height/2)];})() })).filter(x=>x.r[1]>0))`;
const r = await c.send('Runtime.evaluate', { expression: expr, returnByValue: true });
console.log(r.result?.value);
c.close();
