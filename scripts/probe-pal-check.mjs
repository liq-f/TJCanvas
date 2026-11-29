import { chromium } from 'playwright-core';
const CHROME = 'C:/Users/李权峰/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe';
const b = await chromium.launch({ executablePath: CHROME, headless: true });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(String(e)));
p.on('console', (m) => { if (m.type() === 'error') errs.push('c:' + m.text()); });

const settings = (pal, theme) => ({
  theme, palette: pal, ddlHorizonDays: 21, hideCompleted: true,
  gpaScale: '5.0', notifications: true,
  replayUrl: 'https://look.tongji.edu.cn/education/?tenant_code=222#/home?menu_code=C-wdkc,-1',
});

let cur = settings('tongji', 'light');
await p.route('**/api/config', (r) => r.fulfill({ json: { mode: 'token', user: { name: '李权峰' }, hasToken: true, dataDir: '', settings: cur } }));
await p.route('**/api/dashboard', (r) => r.fulfill({ json: { demo: false, generated_at: new Date().toISOString(), user: { name: '李权峰' }, courses: [], assignments: [], announcements: [], grades: {}, stats: { upcoming: 0, overdue: 0, next7: 0, load: [] } } }));

await p.goto('http://127.0.0.1:5300/#/settings', { waitUntil: 'networkidle' });
await p.waitForTimeout(800);

const info = await p.evaluate(() => {
  const grid = document.querySelector('.palette-grid');
  const cards = [...document.querySelectorAll('.palette-card')];
  const r = grid?.getBoundingClientRect();
  return {
    grid: r ? { w: Math.round(r.width), h: Math.round(r.height) } : null,
    cols: grid ? getComputedStyle(grid).gridTemplateColumns : null,
    count: cards.length,
    names: cards.map((c) => c.querySelector('.palette-name')?.textContent),
    dot: cards[0] ? getComputedStyle(cards[0].querySelector('.palette-dot')).backgroundImage.slice(0, 80) : null,
    on: cards.filter((c) => c.dataset.on === 'true').map((c) => c.querySelector('.palette-name')?.textContent),
    rootPal: document.documentElement.dataset.palette,
    accent: getComputedStyle(document.documentElement).getPropertyValue('--accent'),
    bodyBg: getComputedStyle(document.body).backgroundColor,
    overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  };
});
console.log(JSON.stringify(info, null, 1));
console.log('errs', errs.slice(0, 4));
await b.close();
