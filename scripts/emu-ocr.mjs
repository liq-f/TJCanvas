import { connect, pageTarget } from './cdp.mjs';
import fs from 'node:fs';

const b64 = fs.readFileSync(process.argv[2], 'utf8');
const t = await pageTarget();
const c = await connect(t.webSocketDebuggerUrl);
await c.send('Runtime.enable');
const expr = `Capacitor.Plugins.TjOcr.recognize({base64:${JSON.stringify(b64)}})
  .then(r => JSON.stringify({ n: (r.text || '').length, blocks: (r.blocks || []).length, head: (r.text || '').slice(0, 300) }))
  .catch(e => 'ERR ' + e.message)`;
const r = await c.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
console.log(JSON.stringify(r.result?.value ?? r.exceptionDetails?.text));
c.close();
