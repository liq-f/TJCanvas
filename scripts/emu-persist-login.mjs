import { connect, pageTarget } from './cdp.mjs';
const t = await pageTarget();
const c = await connect(t.webSocketDebuggerUrl);
await c.send('Runtime.enable');

const expr = `(async () => {
  const P = window.Capacitor.Plugins;
  const out = {};
  let res = null;
  for (let i = 0; i < 3; i += 1) {
    try {
      res = await P.TjAuth.login({ username: '2454436', password: '320057964Tj' });
      if (res && res.cookies) break;
    } catch (e) {
      out['err' + i] = String((e && e.message) || e);
    }
  }
  if (!res || !res.cookies) { out.fail = true; return JSON.stringify(out); }
  await P.Preferences.set({ key: 'tj.session', value: JSON.stringify(res.cookies) });
  await P.Preferences.set({ key: 'tj.saveduser', value: '2454436' });
  out.saved = Object.keys(res.cookies);
  return JSON.stringify(out);
})()`;
const r = await c.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
console.log(r.result?.value ?? JSON.stringify(r));
c.close();
