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
    const r=await CapacitorHttp.get({url:'https://1.tongji.edu.cn/api/electionservice/reportManagement/findStudentTimetab?calendarId=122&_t='+Date.now(), headers:h});
    const arr=r.data.data||[];
    return JSON.stringify(arr.map(x=>({name:x.courseName, tl:(x.timeTableList||[]).map(y=>({d:y.dayOfWeek,s:y.timeStart,e:y.timeEnd,weeks:y.weeks,weekstr:y.weekstr,weekNum:y.weekNum,room:y.roomIdI18n}))})));
  } catch(e) { return 'ERR '+e.message; }
})()`;
const r = await c.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true, timeout: 90000 });
console.log(r.result?.value);
c.close();
