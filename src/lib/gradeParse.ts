/**
 * 从「成绩单文本」里解析出课程行。
 *
 * 输入通常来自三种地方：
 *  1. 教务系统成绩页的复制粘贴（一行一门课，课程名 学分 成绩）
 *  2. 成绩单截图的 OCR 结果（同 1，但可能有噪声）
 *  3. 手打
 *
 * 教务系统的排版不统一，所以这里不假设固定列，而是按「从右往左找数字」的方式猜：
 * 最后面的 0-100 整数是成绩，它前面 0-20 的小数是学分；五级制（优/良/中/及格）
 * 直接映射成绩点。课程名就是剩下的那一段。
 */

export type ParsedRow = {
  name: string;
  credits: number;
  score: number | null;
  point: number | null;
  note?: string;
  term?: string;
};

const LEVEL_POINT: Record<string, number> = {
  优: 5,
  优秀: 5,
  良: 4,
  良好: 4,
  中: 3,
  中等: 3,
  及格: 2,
  合格: 2,
  通过: 2,
  不及格: 0,
  不合格: 0,
  不通过: 0,
};

/** 学期标题行，例如「2025-2026学年第2学期」 */
const TERM_RE = /(\d{4}\s*[-—]\s*\d{4}\s*学年\s*第?\s*\d\s*学期|\d{4}-\d{4}-\d)/;

const HEADER_HINTS = ['课程名称', '课程名', '学分', '成绩', '绩点', '考核方式', '课程性质'];

function isHeader(line: string): boolean {
  let hits = 0;
  for (const h of HEADER_HINTS) if (line.includes(h)) hits += 1;
  return hits >= 3;
}

/** 去掉课程名首尾多余的标点；括号只在不成对时才剥掉（「体育（羽毛球）」不能被削成「体育（羽毛球」） */
function tidyName(raw: string): string {
  let n = raw.replace(/\s{2,}/g, ' ').trim();
  // 先补齐/去掉不成对的括号，再剥首尾标点，否则「体育（羽毛球）」会被削成「体育（羽毛球」
  const pairs: [string, string][] = [
    ['（', '）'],
    ['(', ')'],
    ['【', '】'],
    ['[', ']'],
  ];
  for (const [open, close] of pairs) {
    const o = n.split(open).length - 1;
    const c = n.split(close).length - 1;
    if (o > c) n = n + close.repeat(o - c);
    else if (c > o) n = n.split(close).join('');
  }
  return n
    .replace(/^[\s:：,，、;；·.。\-]+/g, '')
    .replace(/[\s:：,，、;；·.。\-]+$/g, '')
    .trim();
}

/** 把一行拆成「课程名 + 学分 + 成绩」 */
function parseLine(line: string): ParsedRow | null {
  let s = line
    .replace(/\u00a0/g, ' ')
    .replace(/[|｜]/g, ' ')
    // OCR 经常把「信号与系统 3 91」认成「信号与系统391」，中文与数字之间补一个空格
    .replace(/([\u4e00-\u9fa5）)】])(\d)/g, '$1 $2')
    .replace(/(\d)([\u4e00-\u9fa5（(【])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim();
  if (!s) return null;
  if (isHeader(s)) return null;
  if (/^[\d\s.:%-]+$/.test(s)) return null;

  // 五级制成绩：优/良/中/及格/不及格（可能带「秀」「好」等后缀）
  let point: number | null = null;
  let note: string | undefined;
  const levelKey = Object.keys(LEVEL_POINT)
    .sort((a, b) => b.length - a.length)
    .find((k) => s.includes(k));
  if (levelKey) {
    point = LEVEL_POINT[levelKey];
    note = levelKey;
    // 「良好」「优秀」这类带后缀的写法要把整个词都吃掉，否则会剩下一个「好」
    s = s.replace(new RegExp(`${levelKey}[秀好等尤]?`), ' ');
  }

  // 学分：形如「5」「5.0」「5学分」「4.5 学分」
  let credits = 0;
  const creditRe = /(\d{1,2}(?:\.\d{1,2})?)\s*学分/;
  const cm = s.match(creditRe);
  if (cm) {
    credits = Number(cm[1]);
    s = s.replace(cm[0], ' ');
  }

  // 剩下的数字里，取最后一个 0-100 的整数当成绩
  const nums = Array.from(s.matchAll(/(?<![\d.])(\d{1,3}(?:\.\d{1,2})?)(?![\d.])/g));
  let score: number | null = null;
  let scoreIdx = -1;

  // 五级制（优/良/中/及格）没有百分制成绩，剩下的数字只能是学分
  if (point !== null) {
    const last = nums[nums.length - 1];
    if (last && !credits) {
      const v = Number(last[1]);
      if (v > 0 && v <= 20) credits = v;
    }
    let name0 = s;
    for (const m of nums) name0 = name0.replace(m[0], ' ');
    name0 = tidyName(name0);
    if (!name0 || name0.length < 2) return null;
    return { name: name0, credits: credits || 0, score: null, point, note };
  }

  for (let i = nums.length - 1; i >= 0; i -= 1) {
    const v = Number(nums[i][1]);
    if (v > 0 && v <= 100 && Number.isInteger(v)) {
      score = v;
      scoreIdx = i;
      break;
    }
  }
  if (!credits && scoreIdx > 0) {
    const prev = Number(nums[scoreIdx - 1][1]);
    if (prev > 0 && prev <= 20) credits = prev;
  }

  // 「信号与系统391」这种连写：末尾两位是成绩，前面一位是学分
  if (score === null && nums.length) {
    const last = nums[nums.length - 1][1];
    if (/^\d{3,4}$/.test(last)) {
      const cand = Number(last.slice(-2));
      const cre = Number(last.slice(0, -2));
      if (cand >= 0 && cand <= 100 && cre > 0 && cre <= 20) {
        score = cand;
        credits = credits || cre;
        scoreIdx = nums.length - 1;
      }
    }
  }

  // 课程名 = 去掉数字之后剩下的部分
  let name = s;
  for (const m of nums) name = name.replace(m[0], ' ');
  if (scoreIdx >= 0 && credits === 0) {
    // 只有成绩没有学分时，课程名里可能残留了学分数字，已被上面清掉
  }
  name = tidyName(name);
  if (!name || name.length < 2) return null;
  if (!credits && score === null && point === null) return null;

  return {
    name,
    credits: credits || 0,
    score,
    point,
    note,
  };
}

/** 解析整段文本；同一学期的行会带上 term */
export function parseGradeText(text: string): ParsedRow[] {
  const out: ParsedRow[] = [];
  let term: string | undefined;
  for (const raw of (text || '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const tm = line.match(TERM_RE);
    if (tm && line.length < 40 && !/\d{2,3}\s*$/.test(line)) {
      term = tm[1].replace(/\s+/g, '');
      continue;
    }
    const row = parseLine(line);
    if (row) out.push({ ...row, term });
  }
  return out;
}

/** 去重：同名课程只保留第一条 */
export function dedupeParsed(rows: ParsedRow[]): ParsedRow[] {
  const seen = new Set<string>();
  const out: ParsedRow[] = [];
  for (const r of rows) {
    const k = r.name.trim();
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(r);
  }
  return out;
}
