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
  // 1) sessionless_launch，看返回什么
  const a = await H.get({
    url: 'https://canvas.tongji.edu.cn/api/v1/courses/' + cid + '/external_tools/sessionless_launch?id=54&launch_type=course_navigation',
    headers: { Cookie: cookie, Accept: 'application/json' },
    connectTimeout: 20000, readTimeout: 30000,
  });
  out.sessionless = { status: a.status, data: String(typeof a.data === 'string' ? a.data : JSON.stringify(a.data)).slice(0, 400) };
  // 2) 老办法计时
  const t0 = Date.now();
  const r = await H.get({ url: 'https://canvas.tongji.edu.cn/courses/' + cid + '/external_tools/54', headers: { Cookie: cookie, Accept: 'text/html' }, connectTimeout: 20000, readTimeout: 30000 });
  const html = typeof r.data === 'string' ? r.data : JSON.stringify(r.data);
  const fi = html.indexOf('<form'); const fe = html.indexOf('</form>', fi);
  const form = html.slice(fi, fe + 7);
  const action = (form.match(/action="([^"]+)"/) || [])[1];
  const pairs = [];
  for (const m of form.matchAll(/<input[^>]*>/g)) {
    const nm = (m[0].match(/name="([^"]*)"/) || [])[1];
    const vl = (m[0].match(/value="([^"]*)"/) || [])[1];
    if (nm) pairs.push([nm, vl || '']);
  }
  const body = pairs.map(([k, v]) => encodeURIComponent(k) + '=' + encodeURIComponent(v)).join('&');
  const post = await H.post({ url: action, headers: { Cookie: cookie, 'Content-Type': 'application/x-www-form-urlencoded' }, data: body, connectTimeout: 20000, readTimeout: 30000 });
  const res = typeof post.data === 'string' ? post.data : JSON.stringify(post.data);
  const tk = (res.match(/accessToken = "([^"]+)"/) || [])[1];
  out.formMs = Date.now() - t0;
  out.hasToken = !!tk;
  // 3) 拉记录计时
  const t1 = Date.now();
  const rec = await H.get({
    url: 'https://canvas.tongji.edu.cn/lms-lti-rollcall-tongji/sign/records/?courseCode=' + cid + '&pageSize=100&pageNum=1&total=0',
    headers: { Authorization: tk, Accept: 'application/json' },
    connectTimeout: 20000, readTimeout: 30000,
  });
  out.recMs = Date.now() - t1;
  out.rec = String(typeof rec.data === 'string' ? rec.data : JSON.stringify(rec.data)).slice(0, 700);
  return JSON.stringify(out);
})()`;
const r = await c.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
console.log(r.result?.value || JSON.stringify(r).slice(0, 800));
c.close();
