import { connect, pageTarget } from './cdp.mjs';
const t = await pageTarget();
const c = await connect(t.webSocketDebuggerUrl);
await c.send('Runtime.enable');

const expr = `(async () => {
  const P = window.Capacitor.Plugins;
  const H = P.CapacitorHttp;
  const Pref = P.Preferences;
  const ss = await Pref.get({ key: 'tj.session' });
  let cookie = '';
  try { const j = JSON.parse(ss.value || '{}'); cookie = j['https://canvas.tongji.edu.cn/'] || ''; } catch (e) {}
  const cid = 117029;
  const out = {};
  const t0 = Date.now();
  const a = await H.get({
    url: 'https://canvas.tongji.edu.cn/api/v1/courses/' + cid + '/external_tools/sessionless_launch?id=54&launch_type=course_navigation',
    headers: { Cookie: cookie, Accept: 'application/json' },
    connectTimeout: 20000, readTimeout: 30000,
  });
  const j = typeof a.data === 'string' ? JSON.parse(a.data) : a.data;
  out.ms1 = Date.now() - t0;
  const t1 = Date.now();
  const b = await H.get({ url: j.url, headers: { Cookie: cookie, Accept: 'text/html' }, connectTimeout: 20000, readTimeout: 30000 });
  const html = typeof b.data === 'string' ? b.data : JSON.stringify(b.data);
  out.ms2 = Date.now() - t1;
  out.status = b.status;
  out.len = html.length;
  out.token = (html.match(/accessToken = "([^"]+)"/) || [])[1] ? 'YES' : 'NO';
  out.course = (html.match(/courseCode = (\\d+)/) || [])[1];
  out.head = html.slice(0, 200);
  return JSON.stringify(out);
})()`;
const r = await c.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
console.log(r.result?.value || JSON.stringify(r).slice(0, 600));
c.close();
