import { connect, pageTarget } from './cdp.mjs';
import fs from 'node:fs';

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
  const ids = [115404,117029,116295,117098,116864,114534,115276];
  const out = [];
  for (const cid of ids) {
    const r = await H.get({ url: 'https://canvas.tongji.edu.cn/api/v1/courses/' + cid + '/tabs', headers: { Cookie: cookie, Accept: 'application/json' }, connectTimeout: 20000, readTimeout: 30000 });
    const arr = Array.isArray(r.data) ? r.data : [];
    out.push({ cid, tabs: arr.filter(x => /签到|点名/.test(x.label)).map(x => ({ label: x.label, id: x.id, url: x.url })) });
  }
  return JSON.stringify(out);
})()`;
const r = await c.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
fs.writeFileSync('.rmtest/toolids.json', r.result?.value || JSON.stringify(r), 'utf8');
console.log('ok');
c.close();
