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
  const out = {};
  const cid = 115404;
  // 直接取 LTI 启动页（HTML）
  const r = await H.get({ url: 'https://canvas.tongji.edu.cn/courses/' + cid + '/external_tools/54', headers: { Cookie: cookie, Accept: 'text/html' }, connectTimeout: 20000, readTimeout: 30000 });
  out.status = r.status;
  const html = typeof r.data === 'string' ? r.data : JSON.stringify(r.data);
  out.len = html.length;
  // 找 form action / iframe src / redirect
  const forms = [...html.matchAll(/<form[^>]*action="([^"]+)"/g)].map(m => m[1]);
  out.forms = forms;
  const iframes = [...html.matchAll(/<iframe[^>]*src="([^"]+)"/g)].map(m => m[1]);
  out.iframes = iframes;
  const metas = [...html.matchAll(/http-equiv="refresh"[^>]*content="[^"]*url=([^"]+)"/gi)].map(m => m[1]);
  out.metas = metas;
  out.head = html.slice(0, 600);
  return JSON.stringify(out);
})()`;

const r = await c.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
console.log(r.result?.value ?? JSON.stringify(r));
c.close();
