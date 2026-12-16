/**
 * 切换发版闸门 —— 一个命令，不用手改 JSON。
 *
 * 用法：
 *   node scripts/set-stage.mjs beta 381308   # 只让这些人收到（可多个 id）
 *   node scripts/set-stage.mjs stable        # 全量放开
 *   node scripts/set-stage.mjs               # 只看当前是什么状态
 *
 * 改完记得 push，CI 会用新的闸门重新生成 version.json。
 */
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const file = path.join(root, 'release-channel.json');

function read() {
  if (!fs.existsSync(file)) return { stage: 'stable', allow: [] };
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    console.error('release-channel.json 坏了：', e.message);
    process.exit(1);
  }
}

function write(ch) {
  const out = {
    _readme:
      '发版闸门。stage=beta 时只有 allow 里的 canvas user_id 会收到更新提示；改成 stable 就全量放开。每次发版只需要改这一个文件里的 stage，allow 永久保留。',
    stage: ch.stage,
    allow: ch.allow,
  };
  fs.writeFileSync(file, JSON.stringify(out, null, 2) + '\n', 'utf8');
}

const [stage, ...ids] = process.argv.slice(2);
const cur = read();

if (!stage) {
  console.log(`当前：${cur.stage}` + (cur.stage === 'beta' ? ` · allow ${cur.allow.join(',') || '（空，没人能收到）'}` : ''));
  process.exit(0);
}

if (stage !== 'beta' && stage !== 'stable') {
  console.error('stage 只能是 beta 或 stable');
  process.exit(1);
}

const allow =
  stage === 'beta'
    ? (ids.length ? ids.map(Number) : cur.allow).filter((n) => Number.isFinite(n) && n > 0)
    : cur.allow;

if (stage === 'beta' && !allow.length) {
  console.error('beta 阶段必须给至少一个 user_id，否则谁都收不到更新');
  process.exit(1);
}

write({ stage, allow });
console.log(
  stage === 'beta'
    ? `→ beta，只有 ${allow.join(', ')} 会收到更新提示`
    : '→ stable，全量放开'
);
console.log('别忘了 push，CI 要重新生成 version.json');
