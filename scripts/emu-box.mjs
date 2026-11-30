import { connect, pageTarget } from './cdp.mjs';
const t = await pageTarget();
const c = await connect(t.webSocketDebuggerUrl);
await c.send('Runtime.enable');
const expr = `(()=>{
  const o = document.querySelector('.overlay');
  if (!o) return 'no overlay';
  const m = o.querySelector('.modal');
  const ro = o.getBoundingClientRect();
  const rm = m ? m.getBoundingClientRect() : null;
  const cs = m ? getComputedStyle(m) : null;
  return JSON.stringify({
    vw: innerWidth, vh: innerHeight,
    overlay: [ro.top, ro.left, ro.width, ro.height],
    modal: rm ? [Math.round(rm.top), Math.round(rm.left), Math.round(rm.width), Math.round(rm.height)] : null,
    style: cs ? { position: cs.position, maxHeight: cs.maxHeight, overflow: cs.overflow, transform: cs.transform, opacity: cs.opacity } : null,
    scrollY: scrollY, docH: document.documentElement.scrollHeight,
  });
})()`;
const r = await c.send('Runtime.evaluate', { expression: expr, returnByValue: true });
console.log(r.result?.value);
c.close();
