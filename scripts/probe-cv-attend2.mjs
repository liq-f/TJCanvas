import { connect, pageTarget } from './cdp.mjs';
const t = await pageTarget();
const c = await connect(t.webSocketDebuggerUrl);
await c.send('Runtime.enable');

const expr = `(async () => {
  const P = window.Capacitor.Plugins;
  const H = P.CapacitorHttp;
  const Pref = P.Preferences;
  const out = {};
  const tk = await Pref.get({ key: 'tj.token' });
  const ss = await Pref.get({ key: 'tj.session' });
  out.hasToken = !!tk.value;
  out.tokenLen = (tk.value || '').length;
  let cookie = '';
  try { const j = JSON.parse(ss.value || '{}'); cookie = j['https://canvas.tongji.edu.cn/'] || ''; } catch (e) {}
  out.cookieLen = cookie.length;

  const headers = { Accept: 'application/json' };
  if (tk.value) headers.Authorization = 'Bearer ' + tk.value;
  else if (cookie) headers.Cookie = cookie;

  const g = async (p) => {
    try {
      const r = await H.get({ url: 'https://canvas.tongji.edu.cn' + p, headers, connectTimeout: 20000, readTimeout: 30000 });
      let body = r.data;
      const s = typeof body === 'string' ? body : JSON.stringify(body);
      return { status: r.status, len: s.length, sample: s.slice(0, 200) };
    } catch (e) { return { err: String(e && e.message || e) }; }
  };

  const courses = await g('/api/v1/courses?per_page=100&enrollment_state=active');
  out.courses = courses;
  let cid = null;
  try {
    const arr = typeof courses.sample === 'string' ? null : courses.sample;
    // 重新取一次完整 body
    const r = await H.get({ url: 'https://canvas.tongji.edu.cn/api/v1/courses?per_page=100&enrollment_state=active', headers, connectTimeout: 20000, readTimeout: 30000 });
    if (Array.isArray(r.data) && r.data.length) {
      cid = r.data[0].id;
      out.courseList = r.data.map(x => ({ id: x.id, name: x.name, code: x.course_code })).slice(0, 15);
    }
  } catch (e) { out.listErr = String(e); }

  out.probes = {};
  if (cid) {
    for (const p of ['/attendance', '/roll_calls', '/attendance_events', '/check_ins', '/tabs', '/features']) {
      out.probes[p] = await g('/api/v1/courses/' + cid + p);
    }
    out.cid = cid;
  }
  return JSON.stringify(out);
})()`;

const r = await c.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
console.log(r.result?.value ?? JSON.stringify(r));
c.close();
