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
  const r = await H.get({ url: 'https://canvas.tongji.edu.cn/courses/' + cid + '/external_tools/54', headers: { Cookie: cookie, Accept: 'text/html' }, connectTimeout: 20000, readTimeout: 30000 });
  const html = typeof r.data === 'string' ? r.data : JSON.stringify(r.data);
  // 提取 form 里所有 input
  const fi = html.indexOf('<form');
  const fe = html.indexOf('</form>', fi);
  const form = html.slice(fi, fe + 7);
  const inputs = [...form.matchAll(/<input[^>]*name="([^"]*)"[^>]*value="([^"]*)"/g)].map(m => [m[1], m[2].slice(0, 80)]);
  const inputs2 = [...form.matchAll(/<input[^>]*value="([^"]*)"[^>]*name="([^"]*)"/g)].map(m => [m[2], m[1].slice(0, 80)]);
  out.inputsA = inputs;
  out.inputsB = inputs2;
  out.formLen = form.length;
  out.formHead = form.slice(0, 1200);
  return JSON.stringify(out);
})()`;

const r = await c.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
console.log(r.result?.value ?? JSON.stringify(r));
c.close();
