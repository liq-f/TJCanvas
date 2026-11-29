import { connect, pageTarget } from './cdp.mjs';
const t = await pageTarget();
const c = await connect(t.webSocketDebuggerUrl);
await c.send('Runtime.enable');
await c.send('DOM.enable');
// 找到 file input 的 nodeId
const r = await c.send('Runtime.evaluate', {
  expression: `(()=>{const b=[...document.querySelectorAll('button,label')].find(x=>/图片识别/.test(x.innerText));if(!b)return 'no btn';b.click();return 'clicked'})()`,
  returnByValue: true,
});
console.log('click:', r.result?.value);
await new Promise((s) => setTimeout(s, 800));
const doc = await c.send('DOM.getDocument', { depth: -1 });
function walk(n) {
  if (n.nodeName === 'INPUT' && n.attributes) {
    const a = n.attributes;
    for (let i = 0; i < a.length; i += 2) if (a[i] === 'type' && a[i + 1] === 'file') return n.nodeId;
  }
  for (const ch of n.children || []) {
    const f = walk(ch);
    if (f) return f;
  }
  return null;
}
const id = walk(doc.root);
console.log('input node:', id);
if (id) {
  await c.send('DOM.setFileInputFiles', { nodeId: id, files: ['/sdcard/Download/ocr-synth.png'] });
  console.log('files set');
}
await new Promise((s) => setTimeout(s, 4000));
const out = await c.send('Runtime.evaluate', {
  expression: `(()=>{const l=document.querySelector('.parse-list');const e=document.querySelector('.error-box,.ok-box');return JSON.stringify({list:l?l.innerText.replace(/\\n+/g,' | '):null,msg:e?e.innerText:null})})()`,
  returnByValue: true,
});
console.log(out.result?.value);
c.close();
