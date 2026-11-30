import { connect, pageTarget } from './cdp.mjs';
const t = await pageTarget();
const c = await connect(t.webSocketDebuggerUrl);
await c.send('Runtime.enable');
const expr = `(()=>{
  const input = document.querySelector('input[type=file]');
  if (!input) return 'no input';
  const keys = Object.keys(input).filter(k=>k.startsWith('__react'));
  const out = { keys, hasOnChange: false, hasOnInput: false };
  for (const k of keys) {
    const p = input[k];
    if (p && typeof p === 'object') {
      if (typeof p.onChange === 'function') out.hasOnChange = true;
      if (typeof p.onInput === 'function') out.hasOnInput = true;
    }
  }
  return JSON.stringify(out);
})()`;
const r = await c.send('Runtime.evaluate', { expression: expr, returnByValue: true });
console.log(r.result?.value);
c.close();
