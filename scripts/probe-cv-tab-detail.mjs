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
  const headers = { Accept: 'application/json', Cookie: cookie };
  const g = async (p) => {
    try {
      const r = await H.get({ url: 'https://canvas.tongji.edu.cn' + p, headers, connectTimeout: 20000, readTimeout: 30000 });
      return { status: r.status, data: r.data };
    } catch (e) { return { err: String(e && e.message || e) }; }
  };
  const out = {};
  const cid = 115404;
  for (const tab of ['context_external_tool_54', 'context_external_tool_42', 'context_external_tool_51']) {
    const r = await g('/api/v1/courses/' + cid + '/tabs/' + tab);
    out[tab] = r.data;
  }
  // 也看所有课程的 tabs，确认哪些课有点名签到
  const cs = await g('/api/v1/courses?per_page=100&enrollment_state=active');
  const list = Array.isArray(cs.data) ? cs.data : [];
  out.perCourse = [];
  for (const c of list) {
    const tt = await g('/api/v1/courses/' + c.id + '/tabs');
    const arr = Array.isArray(tt.data) ? tt.data : [];
    const att = arr.find(x => /签到|点名/.test(x.label || ''));
    out.perCourse.push({ id: c.id, name: c.name, attendance: att ? { id: att.id, label: att.label, url: att.html_url } : null });
  }
  return JSON.stringify(out);
})()`;

const r = await c.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
console.log(r.result?.value ?? JSON.stringify(r));
c.close();
