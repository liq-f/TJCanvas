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
    const r1=await CapacitorHttp.get({url:'https://1.tongji.edu.cn/api/electionservice/reportManagement/findStudentTimetab?calendarId=122&_t='+Date.now(), headers:h});
    const r2=await CapacitorHttp.get({url:'https://1.tongji.edu.cn/api/electionservice/reportManagement/getStudentTimetab?calendarId=122&week=12&_t='+Date.now(), headers:h});
    return JSON.stringify({s1:{st:r1.status,code:r1.data&&r1.data.code,msg:r1.data&&r1.data.message,n:Array.isArray(r1.data&&r1.data.data)?r1.data.data.length:null},
      s2:{st:r2.status,code:r2.data&&r2.data.code,msg:r2.data&&r2.data.message,n:Array.isArray(r2.data&&r2.data.data)?r2.data.data.length:null},
      sample2:Array.isArray(r2.data&&r2.data.data)?r2.data.data.slice(0,3):null});
  } catch(e) { return 'ERR '+e.message; }
})()`;
const r = await c.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
console.log(r.result?.value);
c.close();
