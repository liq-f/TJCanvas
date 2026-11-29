import { connect, pageTarget } from './cdp.mjs';
const t = await pageTarget();
const c = await connect(t.webSocketDebuggerUrl);
await c.send('Runtime.enable');
const expr = `(async()=>{
  const {Preferences}=window.Capacitor.Plugins;
  const v=await Preferences.get({key:'tj.tt.122'});
  const d=JSON.parse(v.value);
  const key=s=>s.day+'|'+s.start+'|'+s.end+'|'+s.name+'|'+s.room;
  const bad=[];
  for (let w=1; w<=16; w++) {
    const list=d.slots.filter(s=>{const ws=d.weeks[key(s)];return ws&&ws.includes(w);});
    for (let i=0;i<list.length;i++) for (let j=i+1;j<list.length;j++) {
      const a=list[i], b=list[j];
      if (a.day===b.day && !(a.end<b.start || b.end<a.start)) bad.push({w, a:a.name+'@'+a.start+'-'+a.end+' '+a.room, b:b.name+'@'+b.start+'-'+b.end+' '+b.room});
    }
  }
  return JSON.stringify({overlaps:bad.slice(0,12), total:bad.length});
})()`;
const r = await c.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
console.log(r.result?.value);
c.close();
