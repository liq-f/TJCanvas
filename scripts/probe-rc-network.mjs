import { connect, pageTarget } from './cdp.mjs';
const t = await pageTarget();
const c = await connect(t.webSocketDebuggerUrl);
await c.send('Runtime.enable');
await c.send('Network.enable');

const expr = `(async () => {
  const P = window.Capacitor.Plugins;
  const H = P.CapacitorHttp;
  const Pref = P.Preferences;
  const ss = await Pref.get({ key: 'tj.session' });
  let cookie = '';
  try { const j = JSON.parse(ss.value || '{}'); cookie = j['https://canvas.tongji.edu.cn/'] || ''; } catch (e) {}
  const cid = 115404;
  const r = await H.get({ url: 'https://canvas.tongji.edu.cn/courses/' + cid + '/external_tools/54', headers: { Cookie: cookie, Accept: 'text/html' }, connectTimeout: 20000, readTimeout: 30000 });
  const html = typeof r.data === 'string' ? r.data : JSON.stringify(r.data);
  const fi = html.indexOf('<form');
  const fe = html.indexOf('</form>', fi);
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
  // 存到 localStorage 供新窗口复用
  window.__rc = { html: res, cookie };
  return JSON.stringify({ ok: true, token: (res.match(/accessToken = "([^"]+)"/) || [])[1], course: (res.match(/courseCode = (\\d+)/) || [])[1] });
})()`;

const r = await c.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
console.log(r.result.value);

// 在真实页面里打开 rollcall，监听所有网络请求
await c.send('Page.enable');
await c.send('Page.navigate', { url: 'https://canvas.tongji.edu.cn/lms/rollcall/#/lti/sign/SignRecordPage' });
const reqs = [];
c.on('Network.requestWillBeSent', (p) => {
  const u = p.request.url;
  if (!/\.(js|css|png|jpg|svg|woff2?|ttf)(\?|$)/.test(u)) reqs.push(p.request.method + ' ' + u);
});
await new Promise((res) => setTimeout(res, 12000));
console.log('--- REQUESTS ---');
console.log([...new Set(reqs)].join('\n'));
c.close();
