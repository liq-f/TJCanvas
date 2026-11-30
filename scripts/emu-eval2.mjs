import { connect, pageTarget } from './cdp.mjs';
const t = await pageTarget();
const c = await connect(t.webSocketDebuggerUrl);
await c.send('Runtime.enable');
const r = await c.send('Runtime.evaluate', {
  expression: process.argv[2] || 'document.body.innerText.slice(0,400)',
  returnByValue: true,
  awaitPromise: true,
});
if (r.exceptionDetails) {
  console.log('EXC:', JSON.stringify(r.exceptionDetails.exception?.description || r.exceptionDetails.text).slice(0, 800));
} else {
  console.log(typeof r.result?.value === 'string' ? r.result.value : JSON.stringify(r.result?.value ?? r));
}
c.close();
