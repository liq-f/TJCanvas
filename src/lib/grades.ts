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
    if (r.score === null || r.score === undefined) continue;
    const cr = Number(r.credits) || 0;
    if (cr <= 0) continue;
    wsum += gpaWith(r.score, scale) * cr;
    csum += cr;
    ssum += r.score;
    n += 1;
    for (const b of buckets) {
      if (r.score >= b.min) {
        b.count += 1;
        b.credits += cr;
        break;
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
