import { connect, pageTarget } from './cdp.mjs';
const t = await pageTarget();
const c = await connect(t.webSocketDebuggerUrl);
await c.send('Runtime.enable');
const expr = `(async () => {
  const P = window.Capacitor.Plugins.TjAuth, H = window.Capacitor.Plugins.CapacitorHttp;
  const { token } = await P.jwToken();
  const me = await H.get({ url:'https://1.tongji.edu.cn/api/sessionservice/session/getSessionUser?_t='+Date.now(), headers:{'X-Token':token} });
  const uid = me.data.data.user.uid;
  const g = await H.get({ url:'https://1.tongji.edu.cn/api/scoremanagementservice/scoreGrades/queryMyGrades?studentId='+uid+'&_t='+Date.now(), headers:{'X-Token':token} });
  const terms = g.data.data.term || [];
  const all = [];
  for (const t of terms) for (const ci of (t.creditInfo||[])) all.push({ n: ci.courseName, s: ci.score, gp: ci.gradePoint, cr: ci.credit });
  const numeric = all.filter(x => typeof x.s === 'number' || /^[0-9.]+$/.test(String(x.s||'')));
  return JSON.stringify({ total: all.length, numeric: numeric.length, sampleNumeric: numeric.slice(0,5), sampleAll: all.slice(0,6) });
})()`;
const r = await c.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
console.log(JSON.stringify(r.result?.value ?? r, null, 1));
c.close();
