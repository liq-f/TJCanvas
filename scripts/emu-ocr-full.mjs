import { connect, pageTarget } from './cdp.mjs';
import fs from 'node:fs';
const b64 = fs.readFileSync(process.argv[2], 'utf8');
const t = await pageTarget();
const c = await connect(t.webSocketDebuggerUrl);
await c.send('Runtime.enable');
const expr = `(async () => {
  const out = [];
  // 回到成绩页
  const tab = [...document.querySelectorAll('.tabbar button, .tabbar a')].find(b => /成绩/.test(b.innerText));
  if (tab) { tab.click(); await new Promise(r => setTimeout(r, 1500)); }
  out.push('tab=' + (tab ? 'ok' : 'missing'));
  const input = document.querySelector('input[type=file]');
  if (!input) return out.concat('no input').join(' | ');
  const bin = atob(${JSON.stringify(b64)});
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  const dt = new DataTransfer();
  dt.items.add(new File([arr], 'ocr-synth.png', { type: 'image/png' }));
  input.files = dt.files;
  input.dispatchEvent(new Event('change', { bubbles: true }));
  await new Promise(r => setTimeout(r, 7000));
  const o = document.querySelector('.overlay');
  const m = o && o.querySelector('.modal');
  const rm = m && m.getBoundingClientRect();
  out.push('overlay=' + (o ? 'yes' : 'no'));
  out.push('modalBox=' + (rm ? [Math.round(rm.top), Math.round(rm.left), Math.round(rm.width), Math.round(rm.height)].join(',') : 'null'));
  out.push('vh=' + innerHeight);
  out.push('rows=' + document.querySelectorAll('.parse-row').length);
  out.push('list=' + (document.querySelector('.parse-list') ? document.querySelector('.parse-list').innerText.replace(/\\n+/g, ' / ').slice(0, 300) : 'null'));
  out.push('msg=' + ((document.querySelector('.error-box,.ok-box') || {}).innerText || 'null').slice(0, 120));
  return out.join(' | ');
})()`;
const r = await c.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
console.log(r.result?.value ?? JSON.stringify(r.exceptionDetails?.text));
c.close();
