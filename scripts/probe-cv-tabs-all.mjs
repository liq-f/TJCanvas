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
  const out = [];
  const cs = await g('/api/v1/courses?per_page=100&enrollment_state=active');
  const list = Array.isArray(cs.data) ? cs.data : [];
  for (const co of list) {
    const tt = await g('/api/v1/courses/' + co.id + '/tabs');
    const arr = Array.isArray(tt.data) ? tt.data : [];
    out.push({ id: co.id, name: co.name, tabs: arr.map(x => x.label) });
  }
  return JSON.stringify(out);
})()`;

const r = await c.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
console.log(r.result?.value ?? JSON.stringify(r));
c.close();
