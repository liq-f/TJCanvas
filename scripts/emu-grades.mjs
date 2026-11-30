import { connect, pageTarget } from './cdp.mjs';
const t = await pageTarget();
const c = await connect(t.webSocketDebuggerUrl);
await c.send('Runtime.enable');
const expr = `(async () => {
  const P = window.Capacitor.Plugins.TjAuth;
  const H = window.Capacitor.Plugins.CapacitorHttp;
  const { token } = await P.jwToken();
  const get = async (p) => await H.get({ url: 'https://1.tongji.edu.cn' + p, headers: { 'X-Token': token, 'Accept': 'application/json' }, connectTimeout: 20000, readTimeout: 25000 });
  const me = await get('/api/sessionservice/session/getSessionUser?_t=' + Date.now());
  const uid = me.data.data.user.uid;
  const g = await get('/api/scoremanagementservice/scoreGrades/queryMyGrades?studentId=' + uid + '&_t=' + Date.now());
  const d = g.data.data;
  return JSON.stringify({ status: g.status, code: g.data.code, total: d.totalGradePoint, credit: d.actualCredit, terms: (d.term||[]).map(t => ({ name: t.termName, n: (t.creditInfo||[]).length, avg: t.averagePoint })), sample: JSON.stringify((d.term||[])[0]?.creditInfo?.[0]||{}).slice(0,400) });
})()`;
const r = await c.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
console.log(JSON.stringify(r.result?.value ?? r, null, 1));
c.close();
