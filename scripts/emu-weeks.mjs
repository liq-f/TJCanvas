import { connect, pageTarget } from './cdp.mjs';
const t = await pageTarget();
const c = await connect(t.webSocketDebuggerUrl);
await c.send('Runtime.enable');
const expr = `(async()=>{const {Preferences}=window.Capacitor.Plugins;const v=await Preferences.get({key:'tj.tt.122'});const d=JSON.parse(v.value);const out=d.slots.map(s=>({n:s.name,d:s.day,s:s.start,e:s.end,wk:(d.weeks[s.day+'|'+s.start+'|'+s.end+'|'+s.name+'|'+s.room]||null)}));return JSON.stringify(out);})()`;
const r = await c.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
console.log(r.result?.value);
c.close();
