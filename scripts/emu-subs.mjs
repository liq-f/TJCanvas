import { connect, pageTarget } from './cdp.mjs';
const t = await pageTarget();
const c = await connect(t.webSocketDebuggerUrl);
await c.send('Runtime.enable');
const r = await c.send('Runtime.evaluate', { expression: `(async()=>{const {Preferences}=window.Capacitor.Plugins;const v=await Preferences.get({key:'tj.dash'});const d=JSON.parse(v.value||'{}');const rows=(d.assignments||[]).map(a=>({n:a.name.slice(0,18),due:(a.due_at||'').slice(0,10),ws:a.submission&&a.submission.workflow_state,hs:a.has_submitted_submissions,score:a.submission&&a.submission.score}));return JSON.stringify(rows,null,0);})()`, awaitPromise: true, returnByValue: true });
console.log(r.result?.value);
c.close();
