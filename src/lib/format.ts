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
 * 只看 submission.workflow_state，**绝对不要**看 has_submitted_submissions ——
 * 那个字段的语义是「这门作业有没有任何学生提交过」（教师视角），
 * 用它会导致：别人交了我没交也显示已提交、我自己交了的反而显示未交。
 */
export function isDone(a: { submission?: { workflow_state?: string } | null }): boolean {
  const w = a.submission?.workflow_state;
  return w === 'submitted' || w === 'graded' || w === 'pending_review';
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

/** 稳定的课程配色（无后端颜色时使用） */
const PALETTE = [
  '#4C6EF5',
  '#E8590C',
  '#7048E8',
  '#0CA678',
  '#1098AD',
  '#C2255C',
  '#D6336C',
  '#5F3DC4',
  '#2B8A3E',
  '#E67700',
];

export function courseColor(id: number | string, given?: string | null): string {
  if (given) return given;
  const s = String(id);
  let h = 0;
  for (let i = 0; i < s.length; i += 1) h = (h * 31 + s.charCodeAt(i)) % 9973;
  return PALETTE[h % PALETTE.length];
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
