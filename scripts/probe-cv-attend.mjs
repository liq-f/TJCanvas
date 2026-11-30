import { connect, pageTarget } from './cdp.mjs';
const t = await pageTarget();
const c = await connect(t.webSocketDebuggerUrl);
await c.send('Runtime.enable');

const expr = `(async () => {
  const out = {};
  const base = 'https://canvas.tongji.edu.cn';
  const g = async (p) => {
    try {
      const r = await fetch(base + p, { credentials: 'include', headers: { Accept: 'application/json' } });
      const txt = await r.text();
      let body = txt;
      try { body = JSON.parse(txt); } catch (e) {}
      return { status: r.status, len: txt.length, body };
    } catch (e) { return { err: String(e) }; }
  };
  const courses = await g('/api/v1/courses?per_page=100&enrollment_state=active');
  out.coursesStatus = courses.status;
  const list = Array.isArray(courses.body) ? courses.body : [];
  out.courseCount = list.length;
  out.courses = list.slice(0, 20).map(c => ({ id: c.id, name: c.name, code: c.course_code }));

  // 探测签到相关接口（对第一门课）
  const cid = list[0] && list[0].id;
  out.probeCourse = cid;
  const probes = [
    '/api/v1/courses/' + cid + '/attendance',
    '/api/v1/courses/' + cid + '/roll_calls',
    '/api/v1/courses/' + cid + '/attendance_events',
    '/api/v1/courses/' + cid + '/check_ins',
    '/api/v1/courses/' + cid + '/tabs',
    '/courses/' + cid,
  ];
  out.probes = {};
  for (const p of probes) {
    const r = await g(p);
    out.probes[p] = { status: r.status, len: r.len, sample: typeof r.body === 'string' ? r.body.slice(0, 120) : undefined };
  }
  return JSON.stringify(out);
})()`;

const r = await c.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
console.log(r.result?.value ?? JSON.stringify(r));
c.close();
