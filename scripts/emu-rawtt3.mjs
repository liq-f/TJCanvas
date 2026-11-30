import { connect, pageTarget } from './cdp.mjs';
const t = await pageTarget();
const c = await connect(t.webSocketDebuggerUrl);
await c.send('Runtime.enable');
const expr = `(async()=>{
  try {
    const {Preferences,CapacitorHttp}=window.Capacitor.Plugins;
    const tk=await Preferences.get({key:'jw_token'});
    const sess=await Preferences.get({key:'tj.session'});
    const cookies=JSON.parse(sess.value||'{}');
    const k=Object.keys(cookies).find(x=>x.indexOf('1.tongji')>=0);
    const h={'X-Token':tk.value, Cookie:cookies[k]||'', Referer:'https://1.tongji.edu.cn/'};
    const r=await CapacitorHttp.get({url:'https://1.tongji.edu.cn/api/electionservice/reportManagement/findStudentTimetab?calendarId=122&_t='+Date.now(), headers:h});
    return 'STATUS '+r.status+' BODY '+JSON.stringify(r.data).slice(0,1200);
  } catch(e) { return 'ERR '+e.message; }
})()`;
const r = await c.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
console.log(r.result?.value);
c.close();
