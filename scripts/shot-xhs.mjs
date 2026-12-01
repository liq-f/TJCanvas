// 小红书卡片用截图：带教务处/课表/成绩的 mock，避免出现"还没连接教务处"的空状态
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const CHROME = 'C:/Users/李权峰/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe';
const BASE = 'http://127.0.0.1:5300';
const OUT = 'shots/xhs-raw';
fs.mkdirSync(OUT, { recursive: true });

const CAL = {
  id: 20261, year: 2026, term: 1,
  beginDay: new Date('2026-09-07T00:00:00+08:00').getTime(),
  endDay: new Date('2027-01-24T00:00:00+08:00').getTime(),
  weekNum: 20, teachingWeekStart: 1, teachingWeekEnd: 20, currentWeek: 13,
};
const NODES = [[1, '08:00', '08:45'], [2, '08:50', '09:35'], [3, '10:00', '10:45'], [4, '10:50', '11:35'],
  [5, '13:30', '14:15'], [6, '14:20', '15:05'], [7, '15:30', '16:15'], [8, '16:20', '17:05'],
  [9, '18:30', '19:15'], [10, '19:20', '20:05'], [11, '20:10', '20:55']]
  .map(([node, begin, end]) => ({ node, begin, end }));
const S = (day, start, end, name, teacher, room, code) =>
  ({ day, start, end, name, teacher, room, code, raw: '', campus: 0, week: 0 });
const SLOTS = [
  S(1, 1, 2, '高等数学（下）', '王海', '南校区 一教 301', ''),
  S(1, 3, 4, '体育(3)', '刘敏', '四平路校区 体育场', ''),
  S(1, 7, 8, '工程图学', '王昆', '南校区 一教 205', ''),
  S(1, 9, 11, '光学', '王占山', '瑞安楼阶1', '12401102'),
  S(2, 1, 2, '大学物理（上）', '张建', '南校区 二教 105', ''),
  S(2, 5, 6, 'Python光子学模拟', '魏泽勇', '物理馆 302', '5000281001101'),
  S(2, 7, 8, '《新教伦理与资本主义精神》导读', '郁喆隽', '南校区 二教 301', ''),
  S(2, 9, 10, '创新方法与创业基础', '李慧', '南校区 一教 108', ''),
  S(3, 3, 4, '大学英语（1）', '刘芳', '汇文楼 208', ''),
  S(3, 5, 8, '光学实验', '马艳,金晓峰', '瑞安楼4楼', '58000401'),
  S(4, 5, 6, '中国环境保护的反思', '王学江', '环境学院 明净楼 121', ''),
  S(4, 7, 8, '人工智能与物理学', '严钢', '物理馆 401', ''),
  S(4, 9, 11, '模拟电子技术', '王绪泉', '南116', '5000281006801'),
  S(5, 3, 6, '国际交流英语视听说1', '陈亚萍', '南校区 二教 305', '11033425'),
];
const key = (s) => `${s.day}|${s.start}|${s.end}|${s.name}|${s.room}`;
const WEEKS = Object.fromEntries(SLOTS.map((s) => [key(s), Array.from({ length: 16 }, (_, i) => i + 1)]));

const NOTICES = [
  [8841, '关于同济大学2027年大学生寒假返校宣讲活动的通知', '2026-11-24T09:20:00+08:00', true],
  [8839, '关于2026-2027学年第一学期本科生期末考核信息查询的通知', '2026-11-23T20:15:00+08:00', false],
  [8840, '关于开展同济大学2026年度本科生“学术之星”评选活动的通知', '2026-11-23T17:16:00+08:00', false],
  [8836, '关于启动2026年同济大学优秀博士研究生出国访学项目申报的通知', '2026-11-21T14:02:00+08:00', true],
  [7120, '事关自助打印在读证明、中英文成绩单，请完善个人信息', '2025-02-26T10:30:00+08:00', true],
  [6311, '通知！铁路学生票最新规定 —— 转自“中国铁路”', '2024-01-15T08:00:00+08:00', true],
].map(([id, title, publishTime, read]) => ({ id, title, publishTime, read, author: '教务处' }));

const CUR = '2026-2027学年 第1学期', P2 = '2025-2026学年 第2学期', P1 = '2025-2026学年 第1学期';
const G = (name, credits, score, term, kind) => ({ id: `g-${name}-${term}`, name, credits, score, term, kind, fromJw: true });
const ROWS = [
  G('Python光子学模拟', 3, 92.5, CUR, '必修'), G('电磁场与电磁波', 3.5, 78, CUR, '必修'),
  G('量子力学', 4, 86, CUR, '必修'), G('信号与系统', 3, 94, CUR, '必修'),
  G('大学物理实验（下）', 1.5, 88, CUR, '必修'), G('中国近现代史纲要', 2, 85, CUR, '必修'),
  G('高等数学（下）', 5, 91, P2, '必修'), G('大学物理（上）', 4, 87, P2, '必修'),
  G('线性代数', 3, 89, P2, '必修'), G('电路理论', 3.5, 83, P2, '必修'),
  G('工程制图', 2, 90, P2, '必修'), G('体育（2）', 1, 88, P2, '必修'),
  G('高等数学（上）', 5, 88, P1, '必修'), G('程序设计基础', 3, 94, P1, '必修'),
  G('大学英语（1）', 3, 86, P1, '必修'), G('思想道德与法治', 3, 90, P1, '必修'),
  G('体育（1）', 1, 85, P1, '必修'), G('军训', 2, 92, P1, '必修'),
];

const HIDE = `
.demo-banner { display: none !important }
*, *::before, *::after { animation: none !important; transition: none !important; }
`;

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const ctx = await browser.newContext({
  viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
  locale: 'zh-CN', colorScheme: 'light',
  userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/151.0.0.0 Mobile Safari/537.36',
});
const page = await ctx.newPage();
page.on('pageerror', () => {});

await page.route('**/api/jw/**', async (route) => {
  const url = route.request().url();
  const json = (b) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(b) });
  if (url.includes('/api/jw/status')) return json({ token: true, savedAt: Date.now() });
  if (url.includes('/api/jw/calendar')) return json(CAL);
  if (url.includes('/api/jw/nodes/')) return json(NODES);
  if (url.includes('/api/jw/timetable')) return json({ source: 'semester', slots: SLOTS, weeks: WEEKS });
  if (url.includes('/api/jw/notices')) return json({ total: NOTICES.length, list: NOTICES });
  if (/\/api\/jw\/notice\//.test(url)) return json({ ...NOTICES[1], content: '<p>x</p>' });
  if (url.includes('/api/jw/me')) return json({ uid: '2150000', name: '李同学' });
  return json({});
});
await page.addInitScript((rows) => {
  try { window.localStorage.setItem('CapacitorStorage.tj.grades', JSON.stringify(rows)); } catch {}
}, ROWS);

const routes = [
  ['timetable', '#/timetable'],
  ['home', '#/home'],
  ['courses', '#/courses'],
  ['announce', '#/announce'],
  ['grades', '#/grades'],
  ['replay', '#/replay'],
];
for (const [name, hash] of routes) {
  await page.goto(`${BASE}/${hash}`, { waitUntil: 'networkidle' });
  await page.addStyleTag({ content: HIDE });
  await page.waitForTimeout(1000);
  await page.screenshot({ path: path.join(OUT, `${name}.png`) });
  console.log('shot', name);
}

// 课程详情
await page.goto(`${BASE}/#/courses`, { waitUntil: 'networkidle' });
await page.addStyleTag({ content: HIDE });
await page.waitForTimeout(800);
const card = page.locator('.course-card').nth(1);
if (await card.count()) {
  await card.click();
  await page.waitForTimeout(1200);
  await page.screenshot({ path: path.join(OUT, 'detail.png') });
  console.log('shot detail');
}

await browser.close();
