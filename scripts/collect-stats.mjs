#!/usr/bin/env node
/**
 * 采集仓库数据，按天记进 stats/daily.jsonl，并生成 stats/README.md 给人看。
 *
 * 采集内容：
 *   - 每个 Release 资产（Jike.apk / Jike-debug.apk / version.json）的累计下载数
 *   - 仓库浏览量与独立访客（GitHub 只保留 14 天，所以每天存一次留档）
 *   - 克隆量与独立克隆者
 *   - star / fork / watcher
 *
 * 派生指标：
 *   - 启动次数 ≈ version.json 的下载增量。App 每次冷启动都会拉一次 version.json
 *     判断有没有新版（见 src/lib/update.ts 与 src/App.tsx），所以这个增量就是启动次数。
 *     **不含任何设备标识**，纯粹是"发生了多少次请求"。
 *   - APK 下载量 ≈ Jike.apk 的下载增量。
 *
 * 注意：每次重新发布 latest release，asset 会被删掉重建，id 变、计数归零。
 * 所以增量只在「同一个 asset id 连续两天都出现」时才计算，否则记 null。
 *
 * 跑法：
 *   GH_TOKEN=xxx node scripts/collect-stats.mjs
 *   GH_TOKEN=xxx node scripts/collect-stats.mjs --dry   # 只打印，不写文件
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const STATS_DIR = path.join(ROOT, 'stats');
const DAILY = path.join(STATS_DIR, 'daily.jsonl');
const REPORT = path.join(STATS_DIR, 'README.md');

const OWNER = 'liq-f';
const REPO = 'TJCanvas';
const API = 'https://api.github.com';

const TOKEN = process.env.GH_TOKEN || process.env.GITHUB_TOKEN || '';
const DRY = process.argv.includes('--dry');

const KEEP_DAYS = 400;

/** 北京时间（UTC+8）的 YYYY-MM-DD */
function cnDate(d = new Date()) {
  const t = new Date(d.getTime() + 8 * 3600 * 1000);
  return t.toISOString().slice(0, 10);
}

async function gh(pathname, { optional = false } = {}) {
  const res = await fetch(API + pathname, {
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'tjcanvas-stats',
      'X-GitHub-Api-Version': '2022-11-28',
    },
  });
  if (!res.ok) {
    if (optional) return null;
    throw new Error(`GET ${pathname} -> ${res.status} ${res.statusText}`);
  }
  return res.json();
}

/** 读已有的每日记录，返回 Map<date, snapshot> */
function readDaily() {
  if (!fs.existsSync(DAILY)) return new Map();
  const out = new Map();
  for (const line of fs.readFileSync(DAILY, 'utf8').split('\n')) {
    const s = line.trim();
    if (!s) continue;
    try {
      const o = JSON.parse(s);
      if (o && o.date) out.set(o.date, o);
    } catch {
      // 坏行直接跳过，不能让一行脏数据毁掉整个统计
    }
  }
  return out;
}

/** 最近一次（不含今天）的快照 */
function previousSnapshot(byDate, today) {
  const days = [...byDate.keys()].filter((d) => d < today).sort();
  return days.length ? byDate.get(days[days.length - 1]) : null;
}

/** 在资产列表里按名字找，返回 {id, count} */
function assetOf(snapshot, name) {
  if (!snapshot) return null;
  for (const r of snapshot.releases || []) {
    for (const a of r.assets || []) {
      if (a.name === name) return a;
    }
  }
  return null;
}

/** 同名资产、且 id 没变，才认为增量的基准有效 */
function delta(snapshot, prev, name) {
  const now = assetOf(snapshot, name);
  const before = assetOf(prev, name);
  if (!now || !before) return null;
  if (now.id !== before.id) return null; // 重新发布过，计数归零
  return Math.max(0, now.count - before.count);
}

/** 按日期合并两批 traffic 窗口，同一天取见过的最大值；新批次缺的日期保留旧的 */
function mergeByDay(old, next) {
  const out = { ...(old || {}) };
  for (const [k, v] of Object.entries(next || {})) {
    if (!out[k] || v.count > out[k].count) out[k] = v;
  }
  return out;
}

async function collect() {
  const today = cnDate();

  const repo = await gh(`/repos/${OWNER}/${REPO}`);
  const releases = await gh(`/repos/${OWNER}/${REPO}/releases?per_page=20`);
  const views = await gh(`/repos/${OWNER}/${REPO}/traffic/views`, { optional: true });
  const clones = await gh(`/repos/${OWNER}/${REPO}/traffic/clones`, { optional: true });

  const snapshot = {
    date: today,
    capturedAt: new Date().toISOString(),
    repo: {
      stars: repo.stargazers_count,
      forks: repo.forks_count,
      watchers: repo.subscribers_count,
      openIssues: repo.open_issues_count,
    },
    releases: (releases || []).map((r) => ({
      tag: r.tag_name,
      prerelease: r.prerelease,
      publishedAt: r.published_at,
      assets: (r.assets || []).map((a) => ({
        id: a.id,
        name: a.name,
        size: a.size,
        count: a.download_count,
      })),
    })),
    viewsByDay: {},
    clonesByDay: {},
  };

  for (const v of views?.views || []) {
    snapshot.viewsByDay[v.timestamp.slice(0, 10)] = { count: v.count, uniques: v.uniques };
  }
  for (const c of clones?.clones || []) {
    snapshot.clonesByDay[c.timestamp.slice(0, 10)] = { count: c.count, uniques: c.uniques };
  }

  const byDate = readDaily();
  const current = byDate.get(today);

  // 同一天重跑时不能直接覆盖：GitHub 的 traffic 接口在 Actions 里读不到
  // （GITHUB_TOKEN 没有 traffic 权限，返回 403），如果拿空窗口覆盖掉当天已经存下的
  // 14 天数据，历史就永久丢了。按日期取最大值合并，谁也盖不掉谁。
  snapshot.viewsByDay = mergeByDay(current?.viewsByDay, snapshot.viewsByDay);
  snapshot.clonesByDay = mergeByDay(current?.clonesByDay, snapshot.clonesByDay);

  const prev = previousSnapshot(byDate, today);

  // 同一天重跑：保留当天第一次抓取的整条记录，只把新抓到的 traffic 合并进去。
  // 增量是「上次抓取 → 这次抓取」的差值，重跑一次区间就被拉长，
  // 数字会往上滚，等于把两段算进一行。--force 可以强制重算。
  if (current?.derived && !process.argv.includes('--force')) {
    const kept = {
      ...current,
      // 累计计数（下载数、star）只会往上走，用这次抓到的更新是对的；
      // 但 derived 里的增量必须沿用首次抓取，否则区间被拉长、数字会滚。
      repo: snapshot.repo,
      releases: snapshot.releases,
      viewsByDay: mergeByDay(current.viewsByDay, snapshot.viewsByDay),
      clonesByDay: mergeByDay(current.clonesByDay, snapshot.clonesByDay),
      // 增量沿用首次抓取，但「最后更新」应该说这次真的跑过，否则会停在昨天的时刻
      lastRunAt: snapshot.capturedAt,
      reruns: (current.reruns || 0) + 1,
    };
    byDate.set(today, kept);
    const days = [...byDate.keys()].sort().slice(-KEEP_DAYS);
    const lines = days.map((d) => JSON.stringify(byDate.get(d)));
    return { snapshot: kept, days, lines, reused: true };
  }

  // 增量的区间是「上一次抓取 → 这一次抓取」，长度并不等于一天：
  // GitHub 的 cron 会漂，实测在 19–32 小时之间。所以除了原始增量，还要把
  // 区间长度一起存下来，报表里再折算成「每 24 小时」，否则日期之间没法比。
  const launches = delta(snapshot, prev, 'version.json');
  const apkDownloads = delta(snapshot, prev, 'Jike.apk');
  const debugDownloads = delta(snapshot, prev, 'Jike-debug.apk');

  const from = prev?.capturedAt ? new Date(prev.capturedAt) : null;
  const to = new Date(snapshot.capturedAt);
  const intervalHours = from ? (to - from) / 3600000 : null;

  /** 按区间长度折算成每 24 小时，区间异常（<1h 或 >7 天）时不给数 */
  const perDay = (n) =>
    n === null || !intervalHours || intervalHours < 1 || intervalHours > 168
      ? null
      : Math.round((n / intervalHours) * 24 * 10) / 10;

  snapshot.derived = {
    launches,
    apkDownloads,
    debugDownloads,
    baselineDate: prev ? prev.date : null,
    baselineCapturedAt: prev?.capturedAt ?? null,
    intervalHours: intervalHours === null ? null : Math.round(intervalHours * 10) / 10,
    launchesPerDay: perDay(launches),
    apkPerDay: perDay(apkDownloads),
  };

  byDate.set(today, snapshot);

  const days = [...byDate.keys()].sort().slice(-KEEP_DAYS);
  const lines = days.map((d) => JSON.stringify(byDate.get(d)));

  return { snapshot, days, lines };
}

/**
 * 老记录里没有区间长度（那时候还没记），但 capturedAt 一直在。
 * 这里按「上一条记录的 capturedAt → 这一条的 capturedAt」补出区间与折算值。
 * 只补算派生字段，不动已记录的原始增量。
 */
function backfillIntervals(byDate) {
  const days = [...byDate.keys()].sort();
  for (let i = 0; i < days.length; i++) {
    const s = byDate.get(days[i]);
    const dv = s.derived;
    if (!dv) continue;
    if (dv.intervalHours !== undefined && dv.intervalHours !== null) continue;

    const prev = i > 0 ? byDate.get(days[i - 1]) : null;
    if (!prev?.capturedAt || !s.capturedAt) continue;

    const hours = (new Date(s.capturedAt) - new Date(prev.capturedAt)) / 3600000;
    if (!(hours > 0) || hours > 168) continue;

    const round1 = (n) => Math.round(n * 10) / 10;
    dv.intervalHours = round1(hours);
    dv.baselineCapturedAt = prev.capturedAt;
    if (dv.launches !== null && dv.launches !== undefined) {
      dv.launchesPerDay = round1((dv.launches / hours) * 24);
    }
    if (dv.apkDownloads !== null && dv.apkDownloads !== undefined) {
      dv.apkPerDay = round1((dv.apkDownloads / hours) * 24);
    }
  }
  return byDate;
}

function num(x) {
  return x === null || x === undefined ? '—' : String(x);
}

/** ISO 时间 → 北京时间的 MM-DD HH:MM，用于表格里标区间 */
function shortTime(iso) {
  if (!iso) return '—';
  const t = new Date(new Date(iso).getTime() + 8 * 3600 * 1000);
  return t.toISOString().slice(5, 16).replace('T', ' ');
}

/** ISO 时间 → 北京时间的完整写法，给「最后更新」用 */
function fullTime(iso) {
  if (!iso) return '—';
  const t = new Date(new Date(iso).getTime() + 8 * 3600 * 1000);
  return t.toISOString().slice(0, 16).replace('T', ' ') + '（北京时间）';
}

function buildReport(days, byDate) {
  const last = days[days.length - 1];
  const latest = byDate.get(last);

  // GitHub 的 traffic 数据滞后 1–2 天，抓取当天往往还看不到当天/昨天的数。
  // 所以把每次抓到的 14 天窗口合并起来：同一个日期取见过的最大值，
  // 这样后一次的抓取会把前面缺的那几天补上。
  const mergedViews = {};
  const mergedClones = {};
  for (const d of days) {
    const s = byDate.get(d);
    for (const [k, v] of Object.entries(s.viewsByDay || {})) {
      if (!mergedViews[k] || v.count > mergedViews[k].count) mergedViews[k] = v;
    }
    for (const [k, v] of Object.entries(s.clonesByDay || {})) {
      if (!mergedClones[k] || v.count > mergedClones[k].count) mergedClones[k] = v;
    }
  }

  // 累计：把每天 traffic 的独立访客累加是错的（同一个人多天算多次），
  // 所以这里只报「最后一次抓到的 14 天窗口」和「累计下载」两类不会重复计的数。
  const assetTotal = {};
  for (const d of days) {
    const s = byDate.get(d);
    for (const r of s.releases || []) {
      for (const a of r.assets || []) {
        // 同 id 只取最后一次的值（累计计数，不能相加）
        assetTotal[a.name] = { count: a.count, id: a.id };
      }
    }
  }

  // 全期汇总：只累加有区间的记录（首次抓取没有区间，不能算进去）
  let sumLaunches = 0;
  let sumApk = 0;
  let sumHours = 0;
  let firstWithInterval = null;
  for (const d of days) {
    const dv = byDate.get(d)?.derived;
    if (!dv || dv.launches === null || dv.launches === undefined) continue;
    if (!dv.intervalHours) continue;
    sumLaunches += dv.launches;
    sumApk += dv.apkDownloads ?? 0;
    sumHours += dv.intervalHours;
    if (!firstWithInterval) firstWithInterval = d;
  }
  const perDayOverall = sumHours > 0 ? Math.round((sumLaunches / sumHours) * 24 * 10) / 10 : null;
  const apkPerDayOverall = sumHours > 0 ? Math.round((sumApk / sumHours) * 24 * 10) / 10 : null;

  const rows = days
    .slice(-30)
    .reverse()
    .map((d) => {
      const s = byDate.get(d);
      const dv = s.derived || {};
      const v = mergedViews[d] || {};
      // 区间写法：12-10 23:16→12-12 00:18
      const span = dv.intervalHours
        ? `${shortTime(dv.baselineCapturedAt)}→${shortTime(s.capturedAt)}`
        : '首次抓取';
      return `| ${d} | ${span} | ${num(dv.intervalHours)} | ${num(dv.launches)} | ${num(
        dv.launchesPerDay
      )} | ${num(dv.apkDownloads)} | ${num(v.count)} | ${num(v.uniques)} | ${
        s.repo?.stars ?? '—'
      } |`;
    });

  const viewDays = Object.keys(mergedViews).sort();
  const viewTotal = viewDays.reduce((n, d) => n + mergedViews[d].count, 0);

  return `# 济课 · 使用数据

> 每天北京时间 09:10 由 [\`.github/workflows/stats.yml\`](../.github/workflows/stats.yml) 自动采集，
> 原始记录在 [\`daily.jsonl\`](./daily.jsonl)，一个日期一行。
>
> **为什么能这么统计**：App 每次冷启动都会拉一次 Release 里的 \`version.json\` 判断有没有新版，
> GitHub 会为每个 Release 资产记下载次数，所以 \`version.json\` 的**下载增量就等于启动次数**。
> 整个过程不采集任何设备标识、学号或账号信息——只是"这个文件被请求了几次"。
>
> 两个已知偏差：
> - 是**下限**。App 在 Release 接口失败时会退回 CDN 上的 \`version.json\`，那条路径不计入。
> - 每次重新发布 \`latest\` release，资产会被删除重建、计数归零，当天增量记为 \`—\`。
>
> 浏览 / 克隆来自 GitHub 的 traffic 接口，它要求仓库管理权限，Actions 自带的 token 读不到
> （会静默跳过、保留已有数据）。想让它每天自动更新，就在仓库 Secrets 里加一个
> STATS_TOKEN（个人访问令牌，勾 repo 即可）；不加也能正常跑，只是这两列停在手动运行的那一次。

## 概览

| 指标 | 值 |
| --- | ---: |
| 统计区间 | ${firstWithInterval ?? '—'} 起，共 ${Math.round(sumHours)} 小时 |
| 启动次数 | ${sumLaunches} |
| 日均启动 | ${num(perDayOverall)} |
| APK 新增下载 | ${sumApk} |
| 日均新增下载 | ${num(apkPerDayOverall)} |

## 累计下载

| 文件 | 累计下载 |
| --- | ---: |
${Object.entries(assetTotal)
  .sort((a, b) => b[1].count - a[1].count)
  .map(([name, v]) => `| \`${name}\` | ${v.count} |`)
  .join('\n')}

## 最近 30 天

「区间」是这次增量实际覆盖的时间段——GitHub 的定时任务会漂，实测在 19–32 小时之间，
所以单看「启动次数」没法在日期之间比较，看「折算/天」那一列。

| 日期 | 区间（北京） | 小时 | 启动 | 折算/天 | APK | 浏览 | 独立访客 | star |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
${rows.join('\n')}

## 流量明细

GitHub 只保留 14 天，这里把每次抓到的窗口累加起来留档。

| 日期 | 浏览 | 独立访客 | 克隆 | 独立克隆者 |
| --- | ---: | ---: | ---: | ---: |
${viewDays
  .slice(-30)
  .reverse()
  .map(
    (d) =>
      `| ${d} | ${mergedViews[d].count} | ${mergedViews[d].uniques} | ${num(
        mergedClones[d]?.count
      )} | ${num(mergedClones[d]?.uniques)} |`
  )
  .join('\n')}

_累计留档 ${viewDays.length} 天，浏览合计 ${viewTotal} 次。_
（独立访客不在这里汇总：同一个访客跨天会被重复计，只有 GitHub 的 14 天窗口能给准确总数。）

_最后更新：${fullTime(latest.lastRunAt || latest.capturedAt)}_
`;
}

const { snapshot, days, lines, reused } = await collect();

if (DRY) {
  console.log(JSON.stringify(snapshot, null, 2));
} else {
  fs.mkdirSync(STATS_DIR, { recursive: true });

  const byDate = new Map();
  for (const l of lines) {
    const o = JSON.parse(l);
    byDate.set(o.date, o);
  }
  // 老记录没有区间长度，按相邻两条的 capturedAt 补出来（只算派生字段，不动原始增量）
  backfillIntervals(byDate);

  const finalDays = [...byDate.keys()].sort().slice(-KEEP_DAYS);
  const finalLines = finalDays.map((d) => JSON.stringify(byDate.get(d)));
  fs.writeFileSync(DAILY, finalLines.join('\n') + '\n', 'utf8');
  fs.writeFileSync(REPORT, buildReport(finalDays, byDate), 'utf8');

  console.log(
    `采集完成 ${snapshot.date}：启动 ${num(snapshot.derived.launches)}｜` +
      `APK 下载 ${num(snapshot.derived.apkDownloads)}｜star ${snapshot.repo.stars}｜` +
      `共 ${finalLines.length} 天记录${reused ? '（当天已抓过，沿用首次结果）' : ''}`
  );
}
