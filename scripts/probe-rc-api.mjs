import { connect, pageTarget } from './cdp.mjs';
import fs from 'node:fs';

const t = await pageTarget();
const c = await connect(t.webSocketDebuggerUrl);
await c.send('Runtime.enable');
await c.send('Network.enable');
await c.send('Page.enable');

const bodies = [];
c.on('Network.responseReceived', async (p) => {
  if (!/lms-lti-rollcall/.test(p.response.url)) return;
  bodies.push({ url: p.response.url, status: p.response.status, reqId: p.requestId });
});

await c.send('Page.navigate', { url: 'https://canvas.tongji.edu.cn/lms/rollcall/#/lti/sign/SignRecordPage' });
await new Promise((r) => setTimeout(r, 14000));

for (const b of bodies) {
  let body = '';
  try {
    const r = await c.send('Network.getResponseBody', { requestId: b.reqId });
    body = r.body || '';
    if (r.base64Encoded) body = Buffer.from(body, 'base64').toString('utf8');
  } catch (e) { body = 'ERR ' + e.message; }
  b.body = body.slice(0, 3000);
}
fs.writeFileSync('.rmtest/rc_api.json', JSON.stringify(bodies, null, 1), 'utf8');
console.log('captured', bodies.length);
for (const b of bodies) console.log(b.status, b.url, '\n', b.body.slice(0, 500), '\n---');
c.close();
