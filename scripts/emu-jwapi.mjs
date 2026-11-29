import { connect, pageTarget } from './cdp.mjs';
const t = await pageTarget();
const c = await connect(t.webSocketDebuggerUrl);
await c.send('Runtime.enable');
const expr = `(async () => {
  const P = window.Capacitor.Plugins.TjAuth;
  const H = window.Capacitor.Plugins.CapacitorHttp;
  const { token } = await P.jwToken();
  const get = async (p) => {
    const r = await H.get({ url: 'https://1.tongji.edu.cn' + p, headers: { 'X-Token': token, 'Accept': 'application/json' }, connectTimeout: 20000, readTimeout: 20000 });
    return r;
  };
  const out = {};
  try {
    const a = await get('/api/sessionservice/session/getSessionUser?_t=' + Date.now());
    out.me = { status: a.status, code: a.data && a.data.code, uid: a.data && a.data.data && a.data.data.user && a.data.data.user.uid };
  } catch (e) { out.meErr = String(e && e.message || e); }
  try {
    const b = await get('/api/baseresservice/schoolCalendar/currentTermCalendar?flag=0&_t=' + Date.now());
    out.cal = { status: b.status, code: b.data && b.data.code, id: b.data && b.data.data && b.data.data.schoolCalendar && b.data.data.schoolCalendar.id, week: b.data && b.data.data && b.data.data.week };
  } catch (e) { out.calErr = String(e && e.message || e); }
  return JSON.stringify(out);
})()`;
const r = await c.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
console.log(JSON.stringify(r.result?.value ?? r, null, 1));
c.close();
