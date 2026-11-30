import { connect, pageTarget } from './cdp.mjs';
const b64 = process.argv[2];
const t = await pageTarget();
const c = await connect(t.webSocketDebuggerUrl);
await c.send('Runtime.enable');



const expr = `(async () => {
  const steps = [];
  try {
    const bin = atob(${JSON.stringify(b64)});
    const arr = new Uint8Array(bin.length);
    for (let i=0;i<bin.length;i++) arr[i]=bin.charCodeAt(i);
    const file = new File([arr], 'x.png', { type: 'image/png' });
    steps.push('file ' + file.size);
    const r = await new Promise((res, rej) => {
      const fr = new FileReader();
      fr.onload = () => res(String(fr.result));
      fr.onerror = () => rej(new Error('fr error'));
      fr.readAsDataURL(file);
    });
    steps.push('dataurl ' + r.length);
    const raw = r.split(',')[1];
    const out = await Capacitor.Plugins.TjOcr.recognize({ base64: raw });
    steps.push('ocr ' + (out.text||'').length);
  } catch (e) {
    steps.push('ERR ' + (e && e.message));
  }
  return steps.join(' | ');
})()`;
const r = await c.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
console.log(r.result?.value ?? JSON.stringify(r.exceptionDetails?.text));
c.close();
