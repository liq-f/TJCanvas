import { connect, pageTarget } from './cdp.mjs';
const t = await pageTarget();
const c = await connect(t.webSocketDebuggerUrl);
await c.send('Runtime.enable');
const expr = `(()=>{
  const box = document.querySelector('.error-box, .ok-box');
  const list = document.querySelector('.parse-list');
  const modal = document.querySelector('.paste-area');
  return JSON.stringify({
    msg: box ? box.innerText.slice(0,300) : null,
    list: list ? list.innerText.replace(/\\n+/g,' | ').slice(0,400) : null,
    paste: modal ? modal.innerText.slice(0,200) : null,
    scanning: /识别中/.test(document.body.innerText),
  });
})()`;
const r = await c.send('Runtime.evaluate', { expression: expr, returnByValue: true });
console.log(r.result?.value);
c.close();
