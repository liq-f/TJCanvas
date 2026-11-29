import { connect, pageTarget } from './cdp.mjs';
const t = await pageTarget();
console.log('target:', t.url, t.title);
const c = await connect(t.webSocketDebuggerUrl);
await c.send('Runtime.enable');
const r = await c.send('Runtime.evaluate', { expression: process.argv[2] || 'document.body.innerText.slice(0,400)', returnByValue: true, awaitPromise: true });
console.log(JSON.stringify(r.result?.value ?? r, null, 1));
c.close();
