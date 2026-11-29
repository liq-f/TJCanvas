import { connect, pageTarget } from './cdp.mjs';
const t = await pageTarget();
const c = await connect(t.webSocketDebuggerUrl);
await c.send('Runtime.enable');
const expr = `(()=>{
  const m = document.querySelector('.overlay .modal');
  if (!m) return 'none';
  const chain = [];
  let n = m;
  while (n && n !== document.documentElement) {
    const cs = getComputedStyle(n);
    const r = n.getBoundingClientRect();
    chain.push({
      tag: n.tagName + '.' + (n.className || '').toString().split(' ').slice(0,2).join('.'),
      pos: cs.position, tr: cs.transform, disp: cs.display, anim: cs.animationName,
      box: [Math.round(r.top), Math.round(r.left), Math.round(r.width), Math.round(r.height)],
    });
    n = n.parentElement;
  }
  return JSON.stringify(chain, null, 1);
})()`;
const r = await c.send('Runtime.evaluate', { expression: expr, returnByValue: true });
console.log(r.result?.value);
c.close();
