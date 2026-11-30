import { connect, pageTarget } from './cdp.mjs';
const t = await pageTarget();
const c = await connect(t.webSocketDebuggerUrl);
await c.send('Runtime.enable');
const r = await c.send('Runtime.evaluate', { expression: `(async()=>{const {Preferences}=window.Capacitor.Plugins;const v=await Preferences.get({key:'tj.dash'});const d=JSON.parse(v.value||'{}');return JSON.stringify((d.courses||[]).map(c=>({id:c.id,name:c.name,code:c.course_code,teacher:c.teacher,credits:c.credits,term:c.term})));})()`, awaitPromise: true, returnByValue: true });
console.log(r.result?.value);
c.close();
