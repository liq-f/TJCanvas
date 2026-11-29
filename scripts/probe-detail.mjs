import { chromium } from 'playwright-core';
import fs from 'node:fs';

const CHROME = 'C:/Users/李权峰/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe';
const OUT = 'shots/detail';
fs.mkdirSync(OUT, { recursive: true });

const now = Date.now();
const iso = (d) => new Date(now + d * 86400000).toISOString();

const dash = {
  demo: false,
  generated_at: new Date(now).toISOString(),
  user: { name: '李权峰' },
  courses: [{ id: 116864, name: '模拟电子技术 5000281006801', course_code: '5000281006801' }],
  assignments: [],
  announcements: [],
  grades: {},
  stats: { upcoming: 0, overdue: 0, next7: 0, load: [] },
};

// 关键：这门作业只在课程详情接口里，dash.assignments 里没有
const courseDetail = {
  course: { id: 116864, name: '模拟电子技术 5000281006801', course_code: '5000281006801' },
  assignments: [
    {
      id: 9001,
      course_id: 116864,
      name: '11.6 模拟电子技术作业（三）',
      due_at: iso(1),
      points_possible: 100,
      submission_types: ['online_upload'],
      html_url: 'https://canvas.tongji.edu.cn/courses/116864/assignments/9001',
      description:
        '<p><strong>第三章</strong> 请完成课后习题 3.1 ~ 3.9，写清推导过程。</p><ul><li>3.1 共射放大电路静态工作点</li><li>3.2 微变等效电路</li></ul><p><a href="https://canvas.tongji.edu.cn/courses/116864/files/6726100?wrap=1">第三章习题.pdf</a></p>',
      submission: { workflow_state: 'unsubmitted', score: null },
    },
  ],
  announcements: [],
  files: [],
  modules: [],
  discussions: [],
};

const b = await chromium.launch({ executablePath: CHROME, headless: true });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(String(e)));
p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });

await p.route('**/api/dashboard', (r) => r.fulfill({ json: dash }));
await p.route('**/api/course/*', (r) => r.fulfill({ json: courseDetail }));
await p.route('**/api/config', (r) =>
  r.fulfill({ json: { mode: 'token', user: dash.user, hasToken: true, dataDir: '', settings: { theme: 'light', palette: 'tongji', ddlHorizonDays: 21, hideCompleted: true, gpaScale: '5.0', notifications: true, replayUrl: '' } } })
);

await p.goto('http://127.0.0.1:5300/#/course/116864', { waitUntil: 'networkidle' });
await p.waitForTimeout(1200);
await p.screenshot({ path: `${OUT}/1-detail.png`, fullPage: true });

// 找到作业行并点击
const row = p.locator('.ddl-item, .ddl-row').first();
console.log('rows', await p.locator('.ddl-item, .ddl-row').count());
if (await row.count()) {
  await row.click();
  await p.waitForTimeout(900);
  await p.screenshot({ path: `${OUT}/2-modal.png` });
  const body = await p.evaluate(() => {
    const el = document.querySelector('.assign-body');
    return {
      exists: !!el,
      text: el ? el.textContent.slice(0, 120) : null,
      html: el ? el.innerHTML.slice(0, 200) : null,
      files: [...document.querySelectorAll('.assign-file')].map((f) => f.textContent),
    };
  });
  console.log(JSON.stringify(body, null, 1));
}
console.log('errs', errs.slice(0, 5));
await b.close();
