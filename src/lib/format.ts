const DAY = 86400_000;

export function parseDate(s: string | null | undefined): Date | null {
  if (!s) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function msLeft(due: string | null): number | null {
  const d = parseDate(due);
  if (!d) return null;
  return d.getTime() - Date.now();
}

export function isOverdue(due: string | null): boolean {
  const ms = msLeft(due);
  return ms !== null && ms < 0;
}

/**
 * 判断「我」是否已提交。
 *
 * 只看「我的 submission」，**绝对不要**看 has_submitted_submissions ——
 * 那个字段的语义是「这门作业有没有任何学生提交过」（教师视角），
 * 用它会导致：别人交了我没交也显示已提交、我自己交了的反而显示未交。
 *
 * workflow_state 之外还认 submitted_at：Canvas 里有一类情况是提交记录已经
 * 落库（submitted_at 有值）但状态还没从 unsubmitted 翻过来 —— 比如教师改了
 * 作业的提交类型、或者小组作业由别人代交、又或者重交窗口关闭后状态被回写。
 * 只要 submitted_at 有值，这份作业客观上就是交过的，不该显示成「未提交」。
 */
export function isDone(a: {
  submission?: { workflow_state?: string; submitted_at?: string | null } | null;
}): boolean {
  const s = a.submission;
  if (!s) return false;
  const w = s.workflow_state;
  if (w === 'submitted' || w === 'graded' || w === 'pending_review') return true;
  // 状态没翻过来但确实交了
  return Boolean(s.submitted_at);
}

/**
 * 提交状态是不是「没取到」。
 *
 * 取数失败时不能退化成「未提交」——那是在拿假消息糊弄用户。
 * 这类作业一律显示「状态未知」，并且不计入逾期/未交统计。
 */
export function isSubmissionUnknown(a: { submission_unknown?: boolean }): boolean {
  return Boolean(a.submission_unknown);
}

/** 界面上该显示的提交状态文案，全站共用一处，避免各页各说各话 */
export type SubmitState = 'graded' | 'submitted' | 'missing' | 'unknown';

export function submitState(a: {
  submission_unknown?: boolean;
  submission?: { workflow_state?: string; submitted_at?: string | null } | null;
}): SubmitState {
  if (isSubmissionUnknown(a)) return 'unknown';
  if (a.submission?.workflow_state === 'graded') return 'graded';
  if (isDone(a)) return 'submitted';
  return 'missing';
}

export const SUBMIT_LABEL: Record<SubmitState, string> = {
  graded: '已批改',
  submitted: '已提交',
  missing: '未提交',
  unknown: '状态未知',
};

/**
 * 是不是「真的还需要我去交」。
 *
 * 逾期数、待办数、周视图、课程速览的「N 个待交」全部必须走这个函数，
 * 而不是 `!isDone(a)`：状态未知的作业我们根本不知道交没交，
 * 把它算进「欠交」就是在报假警——一次网络抖动能让首页红点凭空多出十几条。
 */
export function needsAction(a: {
  submission_unknown?: boolean;
  submission?: { workflow_state?: string; submitted_at?: string | null } | null;
}): boolean {
  return !isSubmissionUnknown(a) && !isDone(a);
}

/** 人性化倒计时：3天5小时 / 5小时12分 / 已逾期2天 */
export function humanize(ms: number): string {
  const abs = Math.abs(ms);
  const d = Math.floor(abs / DAY);
  const h = Math.floor((abs % DAY) / 3600_000);
  const m = Math.floor((abs % 3600_000) / 60_000);
  if (d >= 1) return `${d} 天${h > 0 ? ` ${h} 小时` : ''}`;
  if (h >= 1) return `${h} 小时${m > 0 ? ` ${m} 分` : ''}`;
  return `${Math.max(m, 1)} 分钟`;
}

export type Urgency = 'overdue' | 'critical' | 'soon' | 'normal' | 'far' | 'none';

export function urgency(due: string | null): Urgency {
  const ms = msLeft(due);
  if (ms === null) return 'none';
  if (ms < 0) return 'overdue';
  if (ms < DAY) return 'critical';
  if (ms < 3 * DAY) return 'soon';
  if (ms < 7 * DAY) return 'normal';
  return 'far';
}

export function urgencyLabel(u: Urgency): string {
  switch (u) {
    case 'overdue':
      return '已逾期';
    case 'critical':
      return '今天截止';
    case 'soon':
      return '3 天内';
    case 'normal':
      return '本周';
    case 'far':
      return '之后';
    default:
      return '无截止';
  }
}

const WEEK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

export function fmtDay(d: Date): string {
  const now = new Date();
  const startOf = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((startOf(d) - startOf(now)) / DAY);
  if (diff === 0) return '今天';
  if (diff === 1) return '明天';
  if (diff === 2) return '后天';
  if (diff === -1) return '昨天';
  if (diff > 2 && diff < 7) return WEEK[d.getDay()];
  return `${d.getMonth() + 1} 月 ${d.getDate()} 日`;
}

export function fmtTime(d: Date): string {
  const h = d.getHours();
  const m = d.getMinutes();
  if (h === 23 && m === 59) return '23:59';
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function fmtDateTime(s: string | null): string {
  const d = parseDate(s);
  if (!d) return '无截止';
  return `${fmtDay(d)} ${fmtTime(d)}`;
}

export function fmtBytes(n: number): string {
  if (!n) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let i = 0;
  let v = n;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i += 1;
  }
  return `${v.toFixed(v < 10 && i > 0 ? 1 : 0)} ${units[i]}`;
}

export function relTime(s: string): string {
  const d = parseDate(s);
  if (!d) return '';
  const diff = Date.now() - d.getTime();
  if (diff < 60_000) return '刚刚';
  if (diff < 3600_000) return `${Math.floor(diff / 60_000)} 分钟前`;
  if (diff < DAY) return `${Math.floor(diff / 3600_000)} 小时前`;
  if (diff < 7 * DAY) return `${Math.floor(diff / DAY)} 天前`;
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

/**
 * 课程配色：在色环上按课程总数等分取色。
 *
 * 以前是 12 色数组循环，课程一超过 12 门，第 1 门和第 13 门就撞色；
 * 改成黄金角后色相能散开，但 11 门课里仍会挤出一组相近的绿色。
 * 现在按「本次实际有多少门课」把色环等分（11 门课就是每 32.7° 一个），
 * 同屏任意两门课的色相至少差这么多，加上明度交替，一眼能分开。
 */
let PALETTE_N = 12;

export function setPaletteSize(n: number): void {
  PALETTE_N = Math.max(3, Math.min(24, Math.round(n) || 12));
}

export function paletteAt(i: number): string {
  const step = 360 / PALETTE_N;
  const hue = (i * step) % 360;
  const sat = i % 2 === 0 ? 62 : 56;
  const light = i % 2 === 0 ? 41 : 51;
  return `hsl(${hue.toFixed(1)} ${sat}% ${light}%)`;
}

/** 课程色板（给需要固定色值的地方用，例如图表） */
export const COURSE_PALETTE = Array.from({ length: 12 }, (_, i) => paletteAt(i));

/**
 * 课程 → 颜色的登记表。
 *
 * App 拿到课程列表时按 id 升序登记一次，每门课占一个色位；
 * 课程详情的通知、课表格子、首页课程速览都用这一份，
 * 因此同一个课名在任何地方都是同一个颜色。
 */
let COURSE_ORDER: string[] = [];

export function registerCourseColors(
  courses: { id: number | string; color?: string | null }[]
): void {
  setPaletteSize(courses.length);
  COURSE_ORDER = [...courses]
    .map((c) => String(c.id))
    .sort((a, b) => {
      const na = Number(a);
      const nb = Number(b);
      if (Number.isFinite(na) && Number.isFinite(nb)) return na - nb;
      return a.localeCompare(b);
    });
}

/**
 * 课程 → 颜色。
 *
 * **不采用 Canvas 自带的 course.color**：它那套默认色只有几种，
 * 多门课常常拿到同一个粉色，在课表和通知里就会撞色（用户反馈过）。
 * `given` 参数保留只为兼容旧调用点，不参与取色。
 */
export function courseColor(id: number | string, _given?: string | null): string {
  const key = String(id);
  const idx = COURSE_ORDER.indexOf(key);
  if (idx >= 0) return paletteAt(idx);
  let h = 0;
  for (let i = 0; i < key.length; i += 1) h = (h * 31 + key.charCodeAt(i)) % 9973;
  return paletteAt(h);
}

export function hexAlpha(hex: string, alpha: number): string {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function gpaOf(score: number): number {
  if (score >= 90) return 4.0;
  if (score >= 85) return 3.7;
  if (score >= 82) return 3.3;
  if (score >= 78) return 3.0;
  if (score >= 75) return 2.7;
  if (score >= 72) return 2.3;
  if (score >= 68) return 2.0;
  if (score >= 64) return 1.5;
  if (score >= 60) return 1.0;
  return 0;
}

/**
 * 同济 Canvas 的课程名里带着课程号（"光学 12401102"），course_code 又是同一个字符串，
 * 直接显示会在卡片上重复两遍。这里把名字里的课程号剥掉，并从名字尾部猜出真正的课程号。
 */
export function splitCourseName(name?: string, code?: string): { name: string; code: string } {
  const n = (name || '').trim();
  const c = (code || '').trim();
  if (!n) return { name: c || '未命名课程', code: c };

  // 名字尾部的一串数字/字母，通常就是课程号
  const m = n.match(/^(.*?)[\s\u3000]+([A-Za-z0-9][A-Za-z0-9\-_.]{3,})$/);
  if (m) {
    const base = m[1].trim();
    const tail = m[2].trim();
    if (base && (!c || c === n || c === tail)) return { name: base, code: tail };
  }

  // 课程号与名字完全相同，又没有可剥的尾部，就干脆不显示课程号
  if (c && c === n) return { name: n, code: '' };
  return { name: n, code: c };
}

/* ------------------------------------------------------------------ */
/*  课程色的浅色版本（课表格子用：浅底 + 深字，明暗主题下都清楚）        */
/* ------------------------------------------------------------------ */

function hexToHsl(hex: string): { h: number; s: number; l: number } {
  const h6 = hex.replace('#', '');
  const full = h6.length === 3 ? h6.split('').map((c) => c + c).join('') : h6;
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
    else if (max === g) h = ((b - r) / d + 2) / 6;
    else h = ((r - g) / d + 4) / 6;
  }
  return { h: Math.round(h * 360), s: Math.round(s * 100), l: Math.round(l * 100) };
}

/** 解析 `#rrggbb` 或 `hsl(h s% l%)`，返回色相与饱和度 */
function hueSat(color: string): { h: number; s: number; l: number } {
  const m = /^hsl\(\s*([\d.]+)\s+([\d.]+)%\s+([\d.]+)%/.exec(color.trim());
  if (m) {
    return { h: Math.round(Number(m[1])), s: Math.round(Number(m[2])), l: Math.round(Number(m[3])) };
  }
  const { h, s, l } = hexToHsl(color);
  return { h, s, l };
}

/** 把课程主色变成课表格子的「浅底 + 深字」一对颜色 */
export function softPair(hex: string): { bg: string; fg: string } {
  const { h, s, l } = hueSat(hex);
  const sat = Math.min(72, Math.max(38, s));
  const bgL = l >= 48 ? 89 : 83;
  return {
    bg: `hsl(${h} ${sat}% ${bgL}%)`,
    fg: `hsl(${h} ${Math.min(64, sat + 6)}% 26%)`,
  };
}

/**
 * 把任意「可能是对象」的字段安全地变成可渲染字符串。
 *
 * 起因：/api/course/:id 曾直接把 Canvas 原始课程丢给前端，term 是
 * {id,name,start_at,end_at,...} 对象，被 React 当子节点渲染 →
 * "Objects are not valid as a React child"（error #31）→ 整页白屏。
 * 后端已修，但渲染层不该因为一个字段的类型意外就整页崩掉。
 */
export function textOf(v: unknown, key = 'name'): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'string') return v;
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (typeof v === 'object') {
    const o = v as Record<string, unknown>;
    if (typeof o[key] === 'string') return o[key] as string;
    if (typeof o.name === 'string') return o.name;
  }
  return '';
}
