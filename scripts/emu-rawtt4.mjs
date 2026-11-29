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
    const out={};
    for (const w of [11,12]) {
      const r=await CapacitorHttp.get({url:'https://1.tongji.edu.cn/api/electionservice/reportManagement/getStudentTimetab?calendarId=122&week='+w+'&_t='+Date.now(), headers:h});
      out['w'+w] = {st:r.status, n:Array.isArray(r.data&&r.data.data)?r.data.data.length:null,
        names:Array.isArray(r.data&&r.data.data)?r.data.data.map(x=>x.courseName+'@'+x.dayOfWeek+'-'+x.timeStart):r.data};
    }
    return JSON.stringify(out);
  } catch(e) { return 'ERR '+e.message; }
})()`;
const r = await c.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true, timeout: 90000 });
console.log(r.result?.value);
c.close();
