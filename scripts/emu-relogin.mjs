import { connect, pageTarget } from './cdp.mjs';
const t = await pageTarget();
const c = await connect(t.webSocketDebuggerUrl);
await c.send('Runtime.enable');
const r = await c.send('Runtime.evaluate', {
  expression: `(async()=>{try{const r=await window.Capacitor.Plugins.TjAuth.jwLogin();return JSON.stringify(r);}catch(e){return 'ERR '+e.message;}})()`,
  awaitPromise: true, returnByValue: true, timeout: 90000,
});
console.log(r.result?.value);
c.close();
