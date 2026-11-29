import { connect } from './cdp.mjs';

const list = await (await fetch('http://127.0.0.1:9222/json/list')).json();
const target = list.find((t) => /look\.tongji/.test(t.url));
if (!target) {
  console.log('no look target');
  process.exit(1);
}
const c = await connect(target.webSocketDebuggerUrl);
await c.send('Runtime.enable');
const expr = process.argv[2] || 'document.body.innerText.slice(0,600)';
const r = await c.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
if (r.exceptionDetails) console.log('EXC', JSON.stringify(r.exceptionDetails.text).slice(0, 300));
else console.log(typeof r.result?.value === 'string' ? r.result.value : JSON.stringify(r.result?.value));
c.close();
