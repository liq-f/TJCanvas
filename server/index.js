import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { getConfig, publicConfig, saveConfig } from './store.js';
import { startCookieLogin, getLoginState, loginWithToken, logout } from './login.js';
import { buildDashboard, computeStats } from './aggregate.js';
import { api, cacheClear } from './canvas.js';
import { jw, jwStatus, clearJwSession, fromSemester, fromWeekly } from './jw.js';
import { startJwLogin, getJwLoginState } from './login.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT || 5300);

const app = express();
app.use(express.json({ limit: '2mb' }));

const wrap = (fn) => (req, res) => {
  Promise.resolve(fn(req, res)).catch((err) => {
    res.status(err.status || 500).json({ error: err.message || String(err) });
  });
};

/* ------------------------------- auth ------------------------------- */

app.get('/api/config', (req, res) => res.json(publicConfig()));

app.post(
  '/api/auth/token',
  wrap(async (req, res) => {
    const out = await loginWithToken(req.body && req.body.token);
    cacheClear();
    res.json(out);
  })
);

app.post('/api/auth/browser', wrap(async (req, res) => {
  const s = await startCookieLogin();
  res.json(s);
}));

app.get('/api/auth/status', (req, res) => res.json(getLoginState()));

app.post('/api/auth/logout', (req, res) => {
  logout();
  cacheClear();
  res.json({ ok: true });
});

/* --------------------------- 教务处 (1.tongji) --------------------------- */

app.get('/api/jw/status', (req, res) => res.json({ ...jwStatus(), login: getJwLoginState() }));

app.post(
  '/api/jw/login',
  wrap(async (req, res) => {
    const s = await startJwLogin();
    res.json(s);
  })
);

app.post('/api/jw/session', (req, res) => {
  const { token, cookie } = req.body || {};
  res.json(jw.save({ token, cookie }));
});

app.post('/api/jw/logout', (req, res) => {
  clearJwSession();
  res.json({ ok: true });
});

app.get(
  '/api/jw/calendar',
  wrap(async (req, res) => res.json(await jw.calendar()))
);

app.get(
  '/api/jw/nodes/:id',
  wrap(async (req, res) => res.json(await jw.classNodes(req.params.id)))
);

app.get(
  '/api/jw/timetable',
  wrap(async (req, res) => {
    const cal = await jw.calendar();
    const sc = cal?.schoolCalendar || {};
    const id = sc.id;
    if (!id) throw new Error('没有取到当前学期');

    // 快路径：一次拿全学期（带 weeks 数组）
    const sem = await jw.semesterTimetable(id).catch(() => null);
    if (Array.isArray(sem) && sem.length) {
      const out = fromSemester(sem);
      return res.json({ source: 'semester', ...out });
    }

    // 兜底：按周遍历 1..weekNum
    const weekNum = Math.min(Number(sc.weekNum) || 20, 30);
    const list = [];
    for (let w = 1; w <= weekNum; w += 1) {
      try {
        const arr = await jw.weekTimetable(id, w);
        if (Array.isArray(arr)) list.push({ week: w, list: arr });
      } catch {
        /* 单周失败忽略 */
      }
    }
    const out = fromWeekly(list);
    res.json({ source: 'weekly', ...out });
  })
);

app.get(
  '/api/jw/me',
  wrap(async (req, res) => {
    const d = await jw.sessionUser();
    const u = d?.user;
    res.json(u ? { uid: String(u.uid), name: u.name, studentCode: u.studentCode } : null);
  })
);

app.get(
  '/api/jw/grades',
  wrap(async (req, res) => {
    const me = await jw.sessionUser();
    const uid = me?.user?.uid;
    if (!uid) throw new Error('没有拿到教务处的学号');
    res.json(await jw.grades(uid));
  })
);

/* ----------------------------- dashboard ---------------------------- */

app.get(
  '/api/dashboard',
  wrap(async (req, res) => {
    const dash = await buildDashboard();
    res.json({ ...dash, stats: computeStats(dash) });
  })
);

app.get(
  '/api/assignments',
  wrap(async (req, res) => {
    const dash = await buildDashboard();
    res.json(dash.assignments);
  })
);

app.get(
  '/api/course/:id',
  wrap(async (req, res) => {
    const cfg = getConfig();
    const id = req.params.id;
    if (cfg.mode === 'none') {
      const dash = await buildDashboard();
      const course = dash.courses.find((c) => String(c.id) === String(id));
      if (!course) return res.status(404).json({ error: '课程不存在' });
      return res.json({
        course,
        assignments: dash.assignments.filter((a) => String(a.course_id) === String(id)),
        announcements: dash.announcements.filter((a) => String(a.course_id) === String(id)),
        files: dash.files,
        modules: [],
        discussions: [],
      });
    }
    const [course, assignments, announcements, files, modules, discussions] = await Promise.all([
      api.course(id),
      api.assignments(id).catch(() => []),
      api.announcements([id]).catch(() => []),
      api.files(id).catch(() => []),
      api.modules(id).catch(() => []),
      api.discussions(id).catch(() => []),
    ]);
    res.json({ course, assignments, announcements, files, modules, discussions });
  })
);

/* ------------------------------ refresh ----------------------------- */

app.post('/api/refresh', (req, res) => {
  cacheClear();
  res.json({ ok: true, at: Date.now() });
});

/* ------------------------------ settings ---------------------------- */

app.post('/api/settings', (req, res) => {
  const patch = req.body || {};
  const cfg = saveConfig({ settings: patch });
  res.json({ ok: true, settings: cfg.settings });
});

/* --------------------------- replay (录课) --------------------------- */

app.get('/api/replay', (req, res) => {
  const cfg = getConfig();
  res.json({
    url: cfg.settings.replayUrl,
    note: '录课回看在智慧教学平台，需要同济统一身份认证。',
  });
});

/* ------------------------------- static ----------------------------- */

const DIST = path.join(ROOT, 'dist');
if (fs.existsSync(DIST)) {
  app.use(express.static(DIST));
  app.get(/^(?!\/api).*/, (req, res) => res.sendFile(path.join(DIST, 'index.html')));
}

app.listen(PORT, '127.0.0.1', () => {
  console.log(`\n  TJCanvas 服务已启动 → http://127.0.0.1:${PORT}\n`);
});
