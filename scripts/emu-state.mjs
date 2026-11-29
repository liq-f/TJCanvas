import { connect, pageTarget } from './cdp.mjs';
const t = await pageTarget();
const c = await connect(t.webSocketDebuggerUrl);
await c.send('Runtime.enable');
const r = await c.send('Runtime.evaluate', { expression: `JSON.stringify({ modal: !!document.querySelector('.overlay'), text: (document.querySelector('.modal')||document.body).innerText.replace(/\\s+/g,' ').slice(0,240), err: (document.querySelector('.error-box')||{}).innerText||'' })`, returnByValue: true });
console.log(r.result?.value);
c.close();
