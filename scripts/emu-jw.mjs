import { connect, pageTarget } from './cdp.mjs';
const t = await pageTarget();
const c = await connect(t.webSocketDebuggerUrl);
await c.send('Runtime.enable');
const expr = `(async () => {
  const P = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.TjAuth;
  if (!P) return 'no plugin';
  const out = {};
  try { out.token = await P.jwToken(); } catch (e) { out.tokenErr = String(e && e.message || e); }
  if (!out.token || !out.token.token) {
    try { out.login = await P.jwLogin(); } catch (e) { out.loginErr = String(e && e.message || e); }
  }
  return JSON.stringify(out);
})()`;
const r = await c.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
console.log(JSON.stringify(r.result?.value ?? r, null, 1));
c.close();
