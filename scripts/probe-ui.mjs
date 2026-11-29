import { chromium } from 'playwright-core';
import fs from 'node:fs';

const CHROME = 'C:/Users/李权峰/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe';
const OUT = process.argv[2] || 'shots/ui2';
fs.mkdirSync(OUT, { recursive: true });

const now = Date.now();
const iso = (d) => new Date(now + d * 86400000).toISOString();
const day = (d) => new Date(now + d * 86400000).toISOString().slice(0, 10);

const dash = {
  demo: false,
  generated_at: new Date(now).toISOString(),
  user: { id: 1, name: '李权峰', short_name: '李权峰', sortable_name: '2454436' },
  courses: [
    { id: 116864, name: '模拟电子技术 5000281006801', course_code: '5000281006801', teacher: '张老师', term: '2025-2026学年第2学期' },
    { id: 117029, name: '光学 12401102', course_code: '12401102', teacher: '王老师', term: '2025-2026学年第2学期' },
    { id: 118001, name: '信号与系统 12401203', course_code: '12401203', teacher: '李老师', term: '2025-2026学年第2学期' },
    { id: 118002, name: '大学英语 12010001', course_code: '12010001', teacher: '刘老师', term: '2025-2026学年第2学期' },
  ],
  assignments: [
    {
      id: 1, course_id: 116864, name: '11.6 模拟电子技术作业（三）', due_at: iso(1),
      points_possible: 100, submission_types: ['online_upload'], html_url: '',
      description: '<p><strong>第三章</strong> 请完成课后习题 3.1 ~ 3.9。</p><ul><li>3.1 共射放大电路静态工作点</li><li>3.2 微变等效电路</li></ul>',
      submission: { workflow_state: 'unsubmitted', score: null },
    },
    {
      id: 2, course_id: 117029, name: '第二章作业', due_at: iso(4),
      points_possible: null, submission_types: ['online_upload'], html_url: '',
      description: '<p>光学第二章习题与思考题，见附件。</p>',
      submission: { workflow_state: 'graded', score: 95 },
    },
    {
      id: 3, course_id: 118001, name: '第 6 周作业：卷积', due_at: iso(9),
      points_possible: 100, submission_types: ['online_upload'], html_url: '',
      description: '', submission: { workflow_state: 'unsubmitted', score: null },
    },
  ],
  announcements: [
    { id: 11, course_id: 116864, title: '第 12 周上机安排调整', message: '本周四的上机课改到周五 15:00，地点不变（物理馆 302）。请提前把作业一的代码 push 到课程 Git 仓库。', posted_at: iso(-0.2), author: '张老师' },
    { id: 12, course_id: 117029, title: '期中考试范围与复习提纲', message: '覆盖第 1–5 章，重点：一维势阱、谐振子、角动量耦合。考试允许带一张 A4 手写公式纸。', posted_at: iso(-1), author: '王老师' },
    { id: 13, course_id: 118001, title: 'Lab 5 预习材料已上传', message: '请在上课前阅读《数字滤波器设计》讲义第 3 节，并准备好 MATLAB 环境。', posted_at: iso(-2.4), author: '李老师' },
    { id: 14, course_id: 116864, title: '作业三评分标准说明', message: '第 3 题按步骤给分，只写结果的扣一半。', posted_at: iso(-3.1), author: '张老师' },
  ],
  grades: {},
  stats: {
    upcoming: 3, overdue: 0, next7: 2,
    load: Array.from({ length: 14 }, (_, i) => ({ date: day(i), count: [1, 1, 0, 2, 0, 0, 1][i % 7] })),
  },
};

const rows = [];
const push = (name, credits, score, term, point) =>
  rows.push({ id: name + term, name, credits, score, term, point: point ?? null });
push('高等数学(A)上', 5, 92, '2024-2025学年第1学期');
push('大学物理', 4, 85, '2024-2025学年第1学期');
push('线性代数', 3, 78, '2024-2025学年第2学期');
push('程序设计基础', 3, 88, '2024-2025学年第2学期');
push('概率论与数理统计', 3, 74, '2025-2026学年第1学期');
push('电路理论', 4, 81, '2025-2026学年第1学期');
push('模拟电子技术', 4, 95, '2025-2026学年第2学期');
push('光学', 4, 88, '2025-2026学年第2学期');
push('形势与政策', 0.5, null, '2025-2026学年第2学期', 5);

const settings = {
  theme: 'light', palette: 'tongji', ddlHorizonDays: 21, hideCompleted: true,
  gpaScale: '5.0', notifications: true,
  replayUrl: 'https://look.tongji.edu.cn/education/?tenant_code=222#/home?menu_code=C-wdkc,-1',
};

const routes = [
  ['home', '#/'], ['courses', '#/courses'], ['grades', '#/grades'],
  ['announce', '#/announce'], ['ddl', '#/ddl'], ['replay', '#/replay'], ['settings', '#/settings'],
  ['timetable', '#/timetable'],
];

const b = await chromium.launch({ executablePath: CHROME, headless: true });

for (const [label, vp, mobile] of [['d', { width: 1440, height: 940 }, false], ['m', { width: 390, height: 844 }, true]]) {
  const ctx = await b.newContext({
    viewport: vp, deviceScaleFactor: mobile ? 2 : 1.5,
    isMobile: mobile, hasTouch: mobile,
  });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await p.route('**/api/dashboard', (r) => r.fulfill({ json: dash }));
  await p.route('**/api/config', (r) =>
    r.fulfill({ json: { mode: 'token', user: dash.user, hasToken: true, dataDir: '', settings } })
  );
  await p.addInitScript((d) => localStorage.setItem('CapacitorStorage.tj.grades', JSON.stringify(d)), rows);

  for (const [name, hash] of routes) {
    await p.goto(`http://127.0.0.1:5300/${hash}`, { waitUntil: 'networkidle' });
    await p.waitForTimeout(650);
    await p.screenshot({ path: `${OUT}/${label}-${name}.png` });
  }
  if (errs.length) console.log(label, 'errs', errs.slice(0, 4));
  await ctx.close();
}

await b.close();
console.log('done', OUT);
