/**
 * 绩点计算器的本地数据。
 *
 * Canvas 上的成绩很多是空的或者不准（老师不一定录），所以成绩页不再依赖
 * Canvas，而是让同学自己维护一份「课程 + 学分 + 成绩」的清单，像常见的
 * 绩点计算器那样即时算加权 GPA。能连上教务处时也可以一键导入。
 */
import { Preferences } from '@capacitor/preferences';

const K_GRADES = 'tj.grades';

export type GradeRow = {
  id: string;
  name: string;
  credits: number;
  /** 百分制成绩；null 表示还没出分 */
  score: number | null;
  /** 教务处直接给出的绩点（五级制课程也能算），优先于按 score 换算 */
  point?: number | null;
  /** 五级制/两档制的原始文字，如「优秀」「通过」 */
  note?: string;
  /** 是否是教务处导入的（导入的不可手改，只能删） */
  fromJw?: boolean;
  term?: string;
  /** 课程性质：必修/选修/通识… */
  kind?: string;
};

/** 同济 4.0 绩点换算（百分制） */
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

/** 同济 5.0 绩点换算（百分制） */
export function gpaOf5(score: number): number {
  if (score >= 90) return 5.0;
  if (score >= 80) return 4.0;
  if (score >= 70) return 3.0;
  if (score >= 60) return 2.0;
  return 0;
}

export type GpaScale = '4.0' | '5.0';

export function gpaWith(score: number, scale: GpaScale): number {
  return scale === '5.0' ? gpaOf5(score) : gpaOf(score);
}

export type GpaResult = {
  gpa: number;
  avg: number;
  credits: number;
  counted: number;
  /** 各档位课程数，用于分布图 */
  dist: { label: string; count: number; credits: number }[];
};

/**
 * 五级制课程（优/良/中/及格/不及格）在教务处只给绩点、没有百分制分数。
 * 换 4.0 制时先折成代表分数再套 gpaOf，和百分制课程的换算保持一致。
 */
const FIVE_LEVEL_SCORE: Record<number, number> = { 5: 95, 4: 85, 3: 75, 2: 65, 1: 50, 0: 40 };

export function pointToScale(point: number, scale: GpaScale): number {
  if (scale === '5.0') return point;
  const score = FIVE_LEVEL_SCORE[Math.round(point)];
  return score === undefined ? point : gpaOf(score);
}

export function computeGpa(rows: GradeRow[], scale: GpaScale): GpaResult {
  let wsum = 0;
  let csum = 0;
  let ssum = 0;
  let n = 0;

  const buckets = [
    { label: '90+', min: 90, count: 0, credits: 0 },
    { label: '85-89', min: 85, count: 0, credits: 0 },
    { label: '80-84', min: 80, count: 0, credits: 0 },
    { label: '75-79', min: 75, count: 0, credits: 0 },
    { label: '70-74', min: 70, count: 0, credits: 0 },
    { label: '60-69', min: 60, count: 0, credits: 0 },
    { label: '<60', min: 0, count: 0, credits: 0 },
  ];

  for (const r of rows) {
    const cr = Number(r.credits) || 0;
    if (cr <= 0) continue;

    // 五级制课程（优/良/中/及格）没有百分制分数，但教务处给了绩点。
    // 折成代表分数后，分档分布和均分也能把它们算进去。
    const direct = typeof r.point === 'number' && Number.isFinite(r.point) ? r.point : null;
    const hasScore = r.score !== null && r.score !== undefined;
    const effScore = hasScore
      ? (r.score as number)
      : direct !== null
        ? FIVE_LEVEL_SCORE[Math.round(direct)]
        : undefined;
    const effPoint = hasScore ? gpaWith(r.score as number, scale) : direct !== null ? pointToScale(direct, scale) : null;
    if (effPoint === null) continue;

    wsum += effPoint * cr;
    csum += cr;
    n += 1;
    if (effScore !== undefined) {
      ssum += effScore;
      for (const b of buckets) {
        if (effScore >= b.min) {
          b.count += 1;
          b.credits += cr;
          break;
        }
      }
    }
  }

  return {
    gpa: csum ? wsum / csum : 0,
    avg: n ? ssum / n : 0,
    credits: csum,
    counted: n,
    dist: buckets.map((b) => ({ label: b.label, count: b.count, credits: b.credits })),
  };
}

/* ---------------------------- 绩点影响预测 ---------------------------- */

/** 把「2025-2026学年第2学期」这类写法归一成 2025-2026-2，方便比较与取学年 */
export function normTerm(term?: string): { key: string; year: string; no: string } {
  const t = (term || '').replace(/\s+/g, '');
  if (!t) return { key: '', year: '', no: '' };
  const m = t.match(/(\d{4})\s*[-—~]\s*(\d{4})/);
  const year = m ? `${m[1]}-${m[2]}` : '';
  const n = t.match(/第?\s*([1-3])\s*学期/);
  const no = n ? n[1] : '';
  return { key: year && no ? `${year}-${no}` : t, year, no };
}

/** 学年（2025-2026）里的全部课程 */
export function rowsOfYear(rows: GradeRow[], year: string): GradeRow[] {
  if (!year) return [];
  return rows.filter((r) => normTerm(r.term).year === year);
}

export type GpaBucket = { gpa: number; credits: number; counted: number; avg: number };

export type GpaProjection = {
  /** 可选的学期列表（去重，最近的在前） */
  terms: { key: string; label: string; year: string }[];
  currentTerm: string;
  /** 不含本学期 */
  before: GpaBucket;
  /** 含本学期 */
  after: GpaBucket;
  /** 本学期单独 */
  current: GpaBucket;
  /** 累积绩点的变化量（after - before），正数为拉高 */
  delta: number;
  /** 同学年：不含本学期 / 含本学期 */
  yearBefore: GpaBucket;
  yearAfter: GpaBucket;
  yearDelta: number;
  year: string;
};

function bucket(rows: GradeRow[], scale: GpaScale): GpaBucket {
  const r = computeGpa(rows, scale);
  return { gpa: r.gpa, credits: r.credits, counted: r.counted, avg: r.avg };
}

/**
 * 算「本学期课程对累计绩点 / 学年绩点的影响」。
 *
 * 没有学期标记的课程算进本学期 —— 同学打开绩点计算器时手敲的多半就是这学期的课，
 * 而教务系统导入的课程都带学期。
 */
export function projectGpa(
  rows: GradeRow[],
  scale: GpaScale,
  currentTerm?: string
): GpaProjection {
  const terms: { key: string; label: string; year: string }[] = [];
  const seen = new Set<string>();
  for (const r of rows) {
    const n = normTerm(r.term);
    if (!n.key || seen.has(n.key)) continue;
    seen.add(n.key);
    terms.push({ key: n.key, label: r.term || n.key, year: n.year });
  }
  terms.sort((a, b) => b.key.localeCompare(a.key));

  const pick = currentTerm || (terms[0]?.key ?? '');
  const year = normTerm(terms.find((t) => t.key === pick)?.label).year;

  const isCurrent = (r: GradeRow) => {
    const n = normTerm(r.term);
    if (!n.key) return true;
    return n.key === pick;
  };

  const cur = rows.filter(isCurrent);
  const past = rows.filter((r) => !isCurrent(r));

  const before = bucket(past, scale);
  const after = bucket(rows, scale);
  const current = bucket(cur, scale);

  const yb = bucket(rowsOfYear(past, year), scale);
  const ya = bucket(rowsOfYear(rows, year), scale);

  return {
    terms,
    currentTerm: pick,
    before,
    after,
    current,
    delta: after.counted && before.counted ? after.gpa - before.gpa : 0,
    yearBefore: yb,
    yearAfter: ya,
    yearDelta: ya.counted && yb.counted ? ya.gpa - yb.gpa : 0,
    year,
  };
}

let cache: GradeRow[] | null = null;

export async function loadGradeRows(): Promise<GradeRow[]> {
  if (cache) return cache;
  const { value } = await Preferences.get({ key: K_GRADES });
  if (!value) {
    cache = [];
    return cache;
  }
  try {
    const parsed = JSON.parse(value) as GradeRow[];
    cache = Array.isArray(parsed) ? parsed : [];
  } catch {
    cache = [];
  }
  return cache;
}

export async function saveGradeRows(rows: GradeRow[]): Promise<void> {
  cache = rows;
  await Preferences.set({ key: K_GRADES, value: JSON.stringify(rows) });
}

export function newRowId(): string {
  return `g${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}
