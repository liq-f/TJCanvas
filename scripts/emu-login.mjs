import { connect, pageTarget } from './cdp.mjs';
const t = await pageTarget();
const c = await connect(t.webSocketDebuggerUrl);
await c.send('Runtime.enable');
const expr = `(async () => {
  const P = window.Capacitor.Plugins.TjAuth;
  const out = {};
  try { out.login = await P.login({ username: '2454436', password: '320057964Tj' }); }
  catch (e) { out.loginErr = String(e && e.message || e); return JSON.stringify(out); }
  try { out.cred = await P.saveCredentials({ username: '2454436', password: '320057964Tj' }); } catch (e) { out.credErr = String(e); }
  try { out.jw = await P.jwLogin(); } catch (e) { out.jwErr = String(e && e.message || e); }
  return JSON.stringify(out);
})()`;
const r = await c.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
console.log(JSON.stringify(r.result?.value ?? r, null, 1));
c.close();
