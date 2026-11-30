import { connect, pageTarget } from './cdp.mjs';
import fs from 'node:fs';

const t = await pageTarget();
const c0 = await connect(t.webSocketDebuggerUrl);
await c0.send('Page.enable');
await c0.send('Page.navigate', { url: 'https://localhost/' });
await new Promise((r) => setTimeout(r, 6000));
c0.close();

const t2 = await pageTarget();
const c = await connect(t2.webSocketDebuggerUrl);
await c.send('Runtime.enable');

const COURSES = [
  [115404, '创新方法与创业基础'],
  [117029, '光学'],
  [116295, '光学实验'],
  [117098, '国际交流英语视听说1'],
  [116864, '模拟电子技术'],
  [114534, '人工智能与物理学'],
  [115276, 'Python光子学模拟'],
];

const expr = `(async () => {
  const P = window.Capacitor.Plugins;
  const H = P.CapacitorHttp;
  const Pref = P.Preferences;
  const ss = await Pref.get({ key: 'tj.session' });
  let cookie = '';
  try { const j = JSON.parse(ss.value || '{}'); cookie = j['https://canvas.tongji.edu.cn/'] || ''; } catch (e) {}
  const getToken = async (cid) => {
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
    return (res.match(/accessToken = "([^"]+)"/) || [])[1];
  };
  const ids = ${JSON.stringify(COURSES.map((x) => x[0]))};
  const out = [];
  for (const cid of ids) {
    const tk = await getToken(cid);
    if (!tk) { out.push({ cid, err: 'no token' }); continue; }
    const rr = await H.get({
      url: 'https://canvas.tongji.edu.cn/lms-lti-rollcall-tongji/sign/records/?courseCode=' + cid + '&pageSize=50&pageNum=1&total=0',
      headers: { Authorization: tk, Accept: 'application/json' },
      connectTimeout: 20000, readTimeout: 30000,
    });
    out.push({ cid, status: rr.status, data: rr.data });
  }
  return JSON.stringify(out);
})()`;

const r = await c.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
const v = r.result?.value;
if (r.exceptionDetails) console.log('EXC', JSON.stringify(r.exceptionDetails).slice(0, 500));
fs.writeFileSync('.rmtest/rc_all.json', typeof v === 'string' ? v : JSON.stringify(r), 'utf8');
console.log('ok');
c.close();
