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
    const paths=[
      '/api/electionservice/reportManagement/findStudentTimetab?calendarId=122',
      '/api/electionservice/reportManagement/findStudentTimetab?calendarId=122&studentId=2454436',
      '/api/electionservice/reportManagement/findStudentTimetab?calendarId=122&pageNum=1&pageSize=200',
      '/api/electionservice/reportManagement/findStudentTimetab?calendarId=122&week=-1',
    ];
    const out={};
    for (const p of paths) {
      const r=await CapacitorHttp.get({url:'https://1.tongji.edu.cn'+p+'&_t='+Date.now(), headers:h});
      const d=r.data||{};
      out[p.slice(p.indexOf('find'))] = {st:r.status, code:d.code, msg:d.message, n:Array.isArray(d.data)?d.data.length:typeof d.data};
    }
    return JSON.stringify(out,null,1);
  } catch(e) { return 'ERR '+e.message; }
})()`;
const r = await c.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true, timeout: 90000 });
console.log(r.result?.value);
c.close();
