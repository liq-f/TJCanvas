import { connect, pageTarget } from './cdp.mjs';
const t = await pageTarget();
const c = await connect(t.webSocketDebuggerUrl);
await c.send('Network.enable');
const r = await c.send('Network.getAllCookies');
for (const k of r.cookies) {
  console.log(k.domain, '|', k.name, '|', String(k.value).slice(0, 40), '| exp', k.expires, '| httpOnly', k.httpOnly, '| path', k.path);
}
c.close();
