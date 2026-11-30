import { connect, pageTarget } from './cdp.mjs';
const t = await pageTarget();
const c = await connect(t.webSocketDebuggerUrl);
await c.send('Runtime.enable');
const expr = `(()=>JSON.stringify({
  route: document.querySelector('.tabbar .active')?.innerText||null,
  inputs: [...document.querySelectorAll('input[type=file]')].map(i=>({accept:i.accept,capture:i.capture,hidden:i.offsetParent===null})),
  labels: [...document.querySelectorAll('label')].map(l=>l.innerText.trim()).slice(0,8),
  paste: !!document.querySelector('.paste-area'),
  parse: !!document.querySelector('.parse-list'),
  body: document.body.innerText.slice(0,120)
}))()`;
const r = await c.send('Runtime.evaluate', { expression: expr, returnByValue: true });
console.log(r.result?.value);
c.close();
