import { connect, pageTarget } from './cdp.mjs';
const t = await pageTarget();
const c = await connect(t.webSocketDebuggerUrl);
await c.send('Runtime.enable');
const expr = `(async () => {
  const P = window.Capacitor.Plugins.TjAuth;
  const H = window.Capacitor.Plugins.CapacitorHttp;
  const { token } = await P.jwToken();
  const get = async (p) => await H.get({ url: 'https://1.tongji.edu.cn' + p, headers: { 'X-Token': token, 'Accept': 'application/json' }, connectTimeout: 20000, readTimeout: 25000 });
  const out = {};
  try {
    const a = await get('/api/electionservice/reportManagement/findStudentTimetab?calendarId=122&_t=' + Date.now());
    const d = a.data && a.data.data;
    out.semester = { status: a.status, code: a.data && a.data.code, type: Array.isArray(d) ? 'array' : typeof d, len: Array.isArray(d) ? d.length : 0 };
    if (Array.isArray(d) && d.length) out.first = JSON.stringify(d[0]).slice(0, 700);
    else out.raw = JSON.stringify(a.data).slice(0, 500);
  } catch (e) { out.semErr = String(e && e.message || e); }
  try {
    const b = await get('/api/electionservice/reportManagement/getStudentTimetab?calendarId=122&week=11&_t=' + Date.now());
    const d2 = b.data && b.data.data;
    out.weekly = { status: b.status, code: b.data && b.data.code, len: Array.isArray(d2) ? d2.length : 0 };
    if (Array.isArray(d2) && d2.length) out.wfirst = JSON.stringify(d2[0]).slice(0, 500);
  } catch (e) { out.wkErr = String(e && e.message || e); }
  return JSON.stringify(out);
})()`;
const r = await c.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
console.log(JSON.stringify(r.result?.value ?? r, null, 1));
c.close();
