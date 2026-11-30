import { connect, pageTarget } from './cdp.mjs';
const t = await pageTarget();
const c = await connect(t.webSocketDebuggerUrl);
await c.send('Runtime.enable');

const expr = `(async () => {
  const out = {};
  const base = 'https://canvas.tongji.edu.cn';
  const ck = (() => { try { return document.cookie; } catch (e) { return ''; } })();
  out.docCookieLen = ck.length;
  const g = async (p) => {
    const r = await fetch(base + p, { credentials: 'include', headers: { Accept: 'application/json' } });
    let body = null;
    const txt = await r.text();
    try { body = JSON.parse(txt); } catch (e) { body = txt.slice(0, 200); }
    return { status: r.status, body };
  };
  const courses = await g('/api/v1/courses?per_page=100&enrollment_state=active');
  out.coursesStatus = courses.status;
  if (Array.isArray(courses.body)) {
    out.courseCount = courses.body.length;
    out.courses = courses.body.map(c => ({ id: c.id, name: c.name, code: c.course_code }));
  } else {
    out.coursesBody = courses.body;
  }
  return JSON.stringify(out);
})()`;

const r = await c.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
console.log(r.result?.value ?? JSON.stringify(r));
c.close();
