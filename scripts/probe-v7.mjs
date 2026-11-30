import { chromium } from 'playwright-core';
const CHROME = 'C:/Users/李权峰/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe';
const b = await chromium.launch({ executablePath: CHROME, headless: true });
const now = Date.now();
const iso = (d) => new Date(now + d * 86400000).toISOString();

const dash = {
  demo: false,
  generated_at: new Date(now).toISOString(),
  user: { id: 1, name: '李权峰', short_name: '李权峰', sortable_name: '2454436' },
  courses: [
    { id: 116864, name: '模拟电子技术 5000281006801', course_code: '5000281006801', teacher: '', term: '' },
    { id: 117029, name: '光学 12401102', course_code: '12401102', teacher: '', term: '' },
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
        '<p><strong>第三章</strong> 请完成课后习题 3.1 ~ 3.9。</p><p>注意：<em>要写清推导过程</em>，只写答案不给分。</p><ul><li>3.1 共射放大电路静态工作点</li><li>3.2 微变等效电路</li></ul><p><a href="https://canvas.tongji.edu.cn/courses/116864/files/6726100?wrap=1">第三章习题.pdf</a></p>',
      submission: { workflow_state: 'unsubmitted', score: null },
    },
    {
      id: 2,
      course_id: 117029,
      name: '第二章作业',
      due_at: iso(6),
      points_possible: null,
      submission_types: ['online_upload'],
      html_url: 'https://canvas.tongji.edu.cn/courses/117029/assignments/2',
      description:
        '<p>光学第二章习题与思考题，见附件。</p><p><a href="https://canvas.tongji.edu.cn/courses/117029/files/6512152?wrap=1">光学第二章习题与思考题 (1).pdf</a></p>',
      submission: { workflow_state: 'graded', score: 95 },
    },
  ],
  announcements: [],
  grades: {},
  stats: { upcoming: 2, overdue: 0, next7: 2, load: Array.from({ length: 14 }, (_, i) => ({ date: new Date(now + i * 86400000).toISOString().slice(0, 10), count: i === 1 ? 1 : i === 6 ? 1 : 0 })) },
};

async function run(ctxOpts, prefix) {
  const ctx = await b.newContext(ctxOpts);
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log(prefix, 'PAGEERR', e.stack?.split('\n').slice(0, 4).join(' | ')));
  await p.route('**/api/dashboard', (r) => r.fulfill({ json: dash }));
  await p.route('**/api/config', (r) =>
    r.fulfill({ json: { mode: 'token', user: dash.user, settings: { theme: 'light', gpaScale: '4.0' } } })
  );
  await p.goto('http://127.0.0.1:5300/#/', { waitUntil: 'networkidle' });
  await p.waitForTimeout(900);
  const item = p.locator('.ddl-item').first();
  console.log(prefix, 'items', await item.count());
  await item.click();
  await p.waitForTimeout(900);
  console.log(prefix, 'modal', await p.locator('.assign-body-wrap').count(), 'body', await p.locator('#assign-body').count());
  await p.screenshot({ path: `shots/v6/${prefix}-assign.png` });
  await ctx.close();
}

await run({ viewport: { width: 1440, height: 940 }, deviceScaleFactor: 2 }, 'd');
await run({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 }, 'm');
await b.close();
