import { connect, pageTarget } from './cdp.mjs';
const mode = process.argv[2] || 'install';
const t = await pageTarget();
const c = await connect(t.webSocketDebuggerUrl);
await c.send('Runtime.enable');
if (mode === 'install') {
  const expr = `(()=>{
    window.__ocrlog = [];
    const input = document.querySelector('input[type=file]');
    if (!input) return 'no input';
    input.addEventListener('change', () => {
      window.__ocrlog.push('change files=' + input.files.length +
        ' size=' + (input.files[0] ? input.files[0].size : -1) +
        ' type=' + (input.files[0] ? input.files[0].type : '-'));
    }, true);
    window.__ocrlog.push('installed');
    return 'ok';
  })()`;
  const r = await c.send('Runtime.evaluate', { expression: expr, returnByValue: true });
  console.log('install:', r.result?.value);
  // 点开选图
  const r2 = await c.send('Runtime.evaluate', {
    expression: `(()=>{const l=document.querySelector('input[type=file]').closest('label');l.click();return 'clicked'})()`,
    returnByValue: true,
  });
  console.log('click:', r2.result?.value);
} else {
  const r = await c.send('Runtime.evaluate', {
    expression: `JSON.stringify({log: window.__ocrlog||[], msg:(document.querySelector('.error-box,.ok-box')||{}).innerText||null, scanning:/识别中/.test(document.body.innerText), list:!!document.querySelector('.parse-list')})`,
    returnByValue: true,
  });
  console.log(r.result?.value);
}
c.close();
