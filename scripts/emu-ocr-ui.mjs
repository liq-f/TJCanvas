import { connect, pageTarget } from './cdp.mjs';
import fs from 'node:fs';
const b64 = fs.readFileSync(process.argv[2], 'utf8');
const t = await pageTarget();
const c = await connect(t.webSocketDebuggerUrl);
await c.send('Runtime.enable');
const expr = `(async () => {
  const log = [];
  window.addEventListener('error', (e) => log.push('err:' + e.message));
  window.addEventListener('unhandledrejection', (e) => log.push('rej:' + (e.reason && e.reason.message)));
  const bin = atob(${JSON.stringify(b64)});
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  const file = new File([arr], 'ocr-synth.png', { type: 'image/png' });
  const input = document.querySelector('input[type=file]');
  log.push('input:' + !!input + ' accept:' + (input && input.accept));
  const dt = new DataTransfer();
  dt.items.add(file);
  input.files = dt.files;
  log.push('files:' + input.files.length);
  input.dispatchEvent(new Event('change', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 9000));
  const l = document.querySelector('.parse-list');
  const box = document.querySelector('.error-box, .ok-box');
  return JSON.stringify({
    log,
    list: l ? l.innerText.replace(/\\n+/g, ' | ').slice(0, 400) : null,
    msg: box ? box.innerText.slice(0, 200) : null,
    paste: !!document.querySelector('.paste-area'),
    scanning: document.body.innerText.includes('识别中'),
  });
})()`;
const r = await c.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
console.log(r.result?.value ?? JSON.stringify(r.exceptionDetails?.text));
c.close();
