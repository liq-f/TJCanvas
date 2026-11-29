import { connect, pageTarget } from './cdp.mjs';
const t = await pageTarget();
const c = await connect(t.webSocketDebuggerUrl);
await c.send('Runtime.enable');
const expr = `(()=>{
  const o = document.querySelector('.overlay');
  if (!o) return 'none';
  const cs = getComputedStyle(o);
  return JSON.stringify({
    kids: [...o.children].map(k => k.tagName + '.' + (k.className||'')),
    cols: cs.gridTemplateColumns,
    rows: cs.gridTemplateRows,
    placeItems: cs.placeItems,
    padding: cs.padding,
    box: (()=>{const r=o.getBoundingClientRect();return [r.top,r.left,r.width,r.height]})(),
    scrollW: document.documentElement.scrollWidth,
    modalMargin: (()=>{const m=o.querySelector('.modal');const c2=getComputedStyle(m);return [c2.marginLeft,c2.marginRight,c2.width,c2.flex,c2.justifySelf]})()
  });
})()`;
const r = await c.send('Runtime.evaluate', { expression: expr, returnByValue: true });
console.log(r.result?.value);
c.close();
