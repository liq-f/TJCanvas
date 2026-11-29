import { connect, pageTarget } from './cdp.mjs';
const t = await pageTarget();
const c = await connect(t.webSocketDebuggerUrl);
await c.send('Runtime.enable');
const expr = `(() => {
  const ins = [...document.querySelectorAll('input')];
  const set = (el, v) => {
    const d = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value');
    d.set.call(el, v);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const info = ins.map(i => i.type + ':' + i.placeholder);
  const u = ins.find(i => i.type === 'text');
  const p = ins.find(i => i.type === 'password');
  if (u) set(u, '2454436');
  if (p) set(p, '320057964Tj');
  return JSON.stringify({ info, u: u && u.value, p: p && p.value.length });
})()`;
const r = await c.send('Runtime.evaluate', { expression: expr, returnByValue: true });
console.log(JSON.stringify(r.result?.value ?? r));
c.close();
