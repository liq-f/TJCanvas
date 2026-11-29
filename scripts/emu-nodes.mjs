import { connect, pageTarget } from './cdp.mjs';
const t = await pageTarget();
const c = await connect(t.webSocketDebuggerUrl);
await c.send('Runtime.enable');
const r = await c.send('Runtime.evaluate', { expression: `(async()=>{const {Preferences}=window.Capacitor.Plugins;const all=await Preferences.keys();const out={keys:all.keys};for(const k of all.keys){if(k.startsWith('tj.tt.')){const v=await Preferences.get({key:k});const d=JSON.parse(v.value);out[k]={nodes:d.nodes,cal:d.calendar,slots:(d.slots||[]).slice(0,3)};}}return JSON.stringify(out);})()`, awaitPromise: true, returnByValue: true });
console.log(r.result?.value);
c.close();
