import { connect, pageTarget } from './cdp.mjs';
const t = await pageTarget();
const c = await connect(t.webSocketDebuggerUrl);
await c.send('Runtime.enable');
const expr = `(async () => {
  const P = window.Capacitor.Plugins.TjAuth;
  const H = window.Capacitor.Plugins.CapacitorHttp;
  const { token } = await P.jwToken();
  const r = await H.get({ url: 'https://1.tongji.edu.cn/api/electionservice/reportManagement/findStudentTimetab?calendarId=122&_t=' + Date.now(), headers: { 'X-Token': token, 'Accept': 'application/json' }, connectTimeout: 20000, readTimeout: 25000 });
  const arr = r.data.data;
  const rows = [];
  for (const c of arr) {
    for (const t of (c.timeTableList || [])) {
      rows.push({ course: c.courseName, day: t.dayOfWeek, s: t.timeStart, e: t.timeEnd, keys: Object.keys(t).join(','), room: t.roomId, roomI18n: t.roomIdI18n, roomLable: t.roomLable, taR: t.timeAndRoom, weeks: (t.weeks||[]).length });
    }
  }
  return JSON.stringify({ total: rows.length, sample: rows.slice(0, 3), roomKeys: [...new Set(rows.flatMap(r => Object.keys(r)))].join(',') });
})()`;
const r = await c.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
console.log(JSON.stringify(r.result?.value ?? r, null, 1));
c.close();
