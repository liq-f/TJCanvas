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
  const tabs = await g('/api/v1/courses/' + cid + '/tabs');
  out.tabs = Array.isArray(tabs.data) ? tabs.data.map(t => ({ id: t.id, label: t.label, type: t.type, url: t.html_url })) : tabs;
  const ext = await g('/api/v1/courses/' + cid + '/external_tools?per_page=50');
  out.externalTools = Array.isArray(ext.data) ? ext.data.map(t => ({ name: t.name, url: t.url, domain: t.domain })) : ext;
  const nav = await g('/api/v1/courses/' + cid + '/front_page');
  out.frontPage = nav.status;
  return JSON.stringify(out);
})()`;

const r = await c.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
console.log(r.result?.value ?? JSON.stringify(r));
c.close();
