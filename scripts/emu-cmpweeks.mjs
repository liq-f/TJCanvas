import { connect, pageTarget } from './cdp.mjs';
const t = await pageTarget();
const c = await connect(t.webSocketDebuggerUrl);
await c.send('Runtime.enable');
const expr = `(async()=>{
  try {
    const {Preferences,CapacitorHttp}=window.Capacitor.Plugins;
    const tk=await window.Capacitor.Plugins.TjAuth.jwToken();
    const sess=await Preferences.get({key:'tj.session'});
    const cookies=JSON.parse(sess.value||'{}');
    const k=Object.keys(cookies).find(x=>x.indexOf('1.tongji')>=0);
    const h={'X-Token':tk.token, Cookie:cookies[k]||'', Referer:'https://1.tongji.edu.cn/'};
    const v=await Preferences.get({key:'tj.tt.122'});
    const d=JSON.parse(v.value);
    const out=[];
    for (let w=1; w<=16; w++) {
      const r=await CapacitorHttp.get({url:'https://1.tongji.edu.cn/api/electionservice/reportManagement/getStudentTimetab?calendarId=122&week='+w+'&_t='+Date.now(), headers:h});
      const api=(r.data&&r.data.data)||[];
      const apiSet=new Set(api.map(x=>x.courseName+'|'+x.dayOfWeek+'|'+x.timeStart+'|'+x.timeEnd));
      const appSet=new Set(d.slots.filter(s=>{const ws=d.weeks[s.day+'|'+s.start+'|'+s.end+'|'+s.name+'|'+s.room];return !ws||ws.includes(w);}).map(s=>s.name+'|'+s.day+'|'+s.start+'|'+s.end));
      const extra=[...appSet].filter(x=>!apiSet.has(x));
      const miss=[...apiSet].filter(x=>!appSet.has(x));
      if (extra.length||miss.length) out.push({w, extra, miss});
    }
    return JSON.stringify(out.length?out:'ALL MATCH');
  } catch(e) { return 'ERR '+e.message; }
})()`;
const r = await c.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true, timeout: 120000 });
console.log(r.result?.value);
c.close();
