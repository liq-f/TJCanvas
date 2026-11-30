import { connect, pageTarget } from './cdp.mjs';
import fs from 'node:fs';

const t = await pageTarget();
const c0 = await connect(t.webSocketDebuggerUrl);
await c0.send('Page.enable');
await c0.send('Page.navigate', { url: 'https://localhost/' });
await new Promise((r) => setTimeout(r, 6000));
c0.close();
const c = await connect(t.webSocketDebuggerUrl);
await c.send('Runtime.enable');
await c.send('Network.enable');
await c.send('Page.enable');

// 先拿一个新鲜 token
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
  return JSON.stringify({ token: (res.match(/accessToken = "([^"]+)"/) || [])[1], course: (res.match(/courseCode = (\\d+)/) || [])[1] });
})()`;
const r0 = await c.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
const { token, course } = JSON.parse(r0.result.value);
console.log('token ok', !!token, 'course', course);

const reqHeaders = [];
c.on('Network.requestWillBeSentExtraInfo', (p) => reqHeaders.push(p.headers));
const bodies = [];
c.on('Network.responseReceived', (p) => {
  if (/lms-lti-rollcall/.test(p.response.url)) bodies.push({ url: p.response.url, status: p.response.status, reqId: p.requestId });
});

const url = `https://canvas.tongji.edu.cn/lms/rollcall/?token=${encodeURIComponent(token)}&courseCode=${course}#/lti/sign/SignRecordPage`;
await c.send('Page.navigate', { url });
await new Promise((r) => setTimeout(r, 15000));

for (const b of bodies) {
  try {
    const r = await c.send('Network.getResponseBody', { requestId: b.reqId });
    b.body = (r.base64Encoded ? Buffer.from(r.body, 'base64').toString('utf8') : r.body || '').slice(0, 4000);
  } catch (e) { b.body = 'ERR ' + e.message; }
}
console.log('--- headers ---');
for (const h of reqHeaders) {
  const keys = Object.keys(h).filter((k) => /token|course|auth/i.test(k));
  if (keys.length) console.log(JSON.stringify(Object.fromEntries(keys.map((k) => [k, h[k]]))));
}
console.log('--- responses ---');
for (const b of bodies) console.log(b.status, b.url, '\n', b.body.slice(0, 1500), '\n---');
fs.writeFileSync('.rmtest/rc_api2.json', JSON.stringify({ reqHeaders, bodies }, null, 1), 'utf8');
c.close();
