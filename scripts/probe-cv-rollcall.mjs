import { connect, pageTarget } from './cdp.mjs';
const t = await pageTarget();
const c = await connect(t.webSocketDebuggerUrl);
await c.send('Runtime.enable');

// 直接点开「点名签到」标签，看它跳到哪个域，再把记录抓回来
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
  const post = await H.post({
    url: action,
    headers: { Cookie: cookie, 'Content-Type': 'application/x-www-form-urlencoded' },
    data: body,
    connectTimeout: 20000,
    readTimeout: 30000,
  });
  const out = { action, fields: pairs.length, status: post.status };
  const res = typeof post.data === 'string' ? post.data : JSON.stringify(post.data);
  out.len = res.length;
  out.head = res.slice(0, 1500);
  return JSON.stringify(out);
})()`;

const r = await c.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
console.log(r.result?.value ?? JSON.stringify(r));
c.close();
