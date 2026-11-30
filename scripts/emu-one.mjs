import { connect, pageTarget } from './cdp.mjs';
const t = await pageTarget();
const c = await connect(t.webSocketDebuggerUrl);
await c.send('Runtime.enable');
const r = await c.send('Runtime.evaluate', { expression: `(async()=>{const {Preferences}=window.Capacitor.Plugins;const v=await Preferences.get({key:'tj.dash'});const d=JSON.parse(v.value||'{}');const k=d.courses.find(c=>c.id===117029);const a=(d.assignments||[]).filter(x=>String(x.course_id)==='117029').slice(0,2);return JSON.stringify({course:k,asg:a});})()`, awaitPromise: true, returnByValue: true });
console.log(r.result?.value);
c.close();
