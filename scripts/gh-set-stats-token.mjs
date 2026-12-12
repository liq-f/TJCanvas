/**
 * 把 STATS_TOKEN 写进仓库 Secrets，让每天的统计 workflow 也能读 traffic 接口。
 *
 * 为什么需要它：GitHub Actions 自带的 GITHUB_TOKEN 没有 traffic 权限，
 * /traffic/views 会返回 403，导致「浏览 / 独立访客」两列永远是空的。
 *
 * 用法（在仓库根目录）：
 *   GH_TOKEN=ghp_xxx node scripts/gh-set-stats-token.mjs
 *   GH_TOKEN=ghp_xxx node scripts/gh-set-stats-token.mjs --delete
 */
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const TOKEN = process.env.GH_TOKEN;
const OWNER = 'liq-f';
const REPO = 'TJCanvas';
const NAME = 'STATS_TOKEN';
const DELETE = process.argv.includes('--delete');

if (!TOKEN) {
  console.error('缺少 GH_TOKEN');
  process.exit(1);
}

// 依赖装在 .toolchain/nodetmp 下，不在仓库根，所以按绝对路径加载（入口是 sealedbox.node.js）
const sealedbox = (
  await import(
    pathToFileURL(
      path.resolve('.toolchain/nodetmp/node_modules/tweetnacl-sealedbox-js/sealedbox.node.js')
    ).href
  )
).default;

const H = {
  Authorization: `Bearer ${TOKEN}`,
  Accept: 'application/vnd.github+json',
  'Content-Type': 'application/json',
  'User-Agent': 'TJCanvas-stats-secret',
};

if (DELETE) {
  const res = await fetch(`https://api.github.com/repos/${OWNER}/${REPO}/actions/secrets/${NAME}`, {
    method: 'DELETE',
    headers: H,
  });
  if (res.status !== 204) throw new Error(`delete ${res.status} ${await res.text()}`);
  console.log(`已删除 ${NAME}`);
  process.exit(0);
}

const keyRes = await fetch(
  `https://api.github.com/repos/${OWNER}/${REPO}/actions/secrets/public-key`,
  { headers: H }
);
if (!keyRes.ok) throw new Error(`public-key ${keyRes.status} ${await keyRes.text()}`);
const keyInfo = await keyRes.json();

const sealed = sealedbox.seal(Buffer.from(TOKEN, 'utf8'), Buffer.from(keyInfo.key, 'base64'));

const put = await fetch(`https://api.github.com/repos/${OWNER}/${REPO}/actions/secrets/${NAME}`, {
  method: 'PUT',
  headers: H,
  body: JSON.stringify({
    encrypted_value: Buffer.from(sealed).toString('base64'),
    key_id: keyInfo.key_id,
  }),
});
if (put.status !== 201 && put.status !== 204) {
  throw new Error(`${NAME}: ${put.status} ${await put.text()}`);
}
console.log(`✓ ${NAME} 已写入（长度 ${TOKEN.length}，不会回显内容）`);
