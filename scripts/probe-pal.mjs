import { chromium } from 'playwright-core';
import fs from 'node:fs';

const CHROME = 'C:/Users/李权峰/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe';
const OUT = 'shots/pal';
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
      id: 1,
      course_id: 116864,
      name: '11.6 模拟电子技术作业（三）',
      due_at: iso(1),
      points_possible: 100,
      submission_types: ['online_upload'],
      html_url: 'https://canvas.tongji.edu.cn/courses/116864/assignments/1',
      description:
        '<p><strong>第三章</strong> 请完成课后习题 3.1 ~ 3.9。</p><ul><li>3.1 共射放大电路静态工作点</li><li>3.2 微变等效电路</li></ul>',
      submission: { workflow_state: 'unsubmitted', score: null },
    },
    {
      id: 2,
      course_id: 117029,
      name: '第二章作业',
      due_at: iso(4),
      points_possible: null,
      submission_types: ['online_upload'],
      html_url: '',
      description: '<p>光学第二章习题与思考题，见附件。</p>',
      submission: { workflow_state: 'graded', score: 95 },
    },
  ],
  announcements: [],
  grades: {},
  stats: {
    upcoming: 2,
    overdue: 0,
    next7: 2,
    load: Array.from({ length: 14 }, (_, i) => ({ date: day(i), count: i === 1 ? 1 : i === 4 ? 1 : 0 })),
  },
};

const b = await chromium.launch({ executablePath: CHROME, headless: true });

const pals = ['tongji', 'brick', 'pine', 'indigo', 'ink', 'amber'];
const themes = ['light', 'dark'];

for (const theme of themes) {
  for (const pal of pals) {
    const ctx = await b.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
    });
    const p = await ctx.newPage();
    const errs = [];
    p.on('pageerror', (e) => errs.push(String(e)));
    p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });

    await p.route('**/api/dashboard', (r) => r.fulfill({ json: dash }));
    await p.route('**/api/config', (r) =>
      r.fulfill({
        json: {
          mode: 'token',
          user: dash.user,
          hasToken: true,
          dataDir: '',
          settings: {
            theme,
            palette: pal,
            ddlHorizonDays: 21,
            hideCompleted: true,
            gpaScale: '5.0',
            notifications: true,
            replayUrl: 'https://look.tongji.edu.cn/education/?tenant_code=222#/home?menu_code=C-wdkc,-1',
          },
        },
      })
    );

    await p.goto('http://127.0.0.1:5300/#/', { waitUntil: 'networkidle' });
    await p.waitForTimeout(600);
    await p.screenshot({ path: `${OUT}/${pal}-${theme}-home.png` });

    await p.goto('http://127.0.0.1:5300/#/settings', { waitUntil: 'networkidle' });
    await p.waitForTimeout(500);
    await p.screenshot({ path: `${OUT}/${pal}-${theme}-set.png`, fullPage: true });

    if (errs.length) console.log(pal, theme, errs.slice(0, 3));
    await ctx.close();
  }
}

await b.close();
console.log('done');
