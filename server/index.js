import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { getConfig, publicConfig, saveConfig } from './store.js';
import { startCookieLogin, getLoginState, loginWithToken, logout } from './login.js';
import { buildDashboard, computeStats, normCourse, normAssignment } from './aggregate.js';
import { api, cacheClear, authHeaders } from './canvas.js';
import { jw, jwStatus, clearJwSession, fromSemester, fromWeekly, notices, noticeDetail } from './jw.js';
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

app.get(
  '/api/jw/notices',
  wrap(async (req, res) => {
    res.json(await notices(req.query.page || 1, req.query.size || 20, req.query.type || '1'));
  })
);

app.get(
  '/api/jw/notice/:id',
  wrap(async (req, res) => {
    res.json(await noticeDetail(req.params.id));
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
    // 必须归一化：Canvas 原始对象里 term 是 {id,name,start_at,...}，
    // 直接丢给前端会被当成 React 子节点渲染 → error #31 整页白屏。
    res.json({
      course: course ? normCourse(course) : null,
      assignments: (assignments || []).map(normAssignment),
      announcements,
      files,
      modules,
      discussions,
    });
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

/* --------------------------- 资源代理（图片/附件） --------------------------- */

/**
 * Canvas 的作业正文里常常只有一张截图或一个 PDF 附件，这些地址都需要带登录态。
 * App 内 WebView 有 Cookie，能直接加载；桌面端只有访问令牌，<img> 请求带不上
 * Authorization，所以统一走这个代理。
 */
app.get(
  '/api/proxy',
  wrap(async (req, res) => {
    const raw = String(req.query.url || '');
    if (!raw) return res.status(400).json({ error: '缺少 url' });
    let u;
    try {
      u = new URL(raw);
    } catch {
      return res.status(400).json({ error: 'url 不合法' });
    }
    if (!/(^|\.)tongji\.edu\.cn$/.test(u.hostname)) {
      return res.status(403).json({ error: '只代理同济域名' });
    }
    const r = await fetch(u.toString(), {
      headers: { Accept: '*/*', 'User-Agent': 'TJCanvas/0.1 (+local desktop client)', ...authHeaders() },
      redirect: 'follow',
    });
    if (!r.ok) return res.status(r.status).json({ error: `上游返回 ${r.status}` });
    const type = r.headers.get('content-type') || 'application/octet-stream';
    res.setHeader('Content-Type', type);
    res.setHeader('Cache-Control', 'private, max-age=600');
    const buf = Buffer.from(await r.arrayBuffer());
    res.end(buf);
  })
);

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
