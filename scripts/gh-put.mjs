/**
 * 用 Contents API 更新单个文件（github.com:443 不可达时替代 git push）。
 * 用法: GH_TOKEN=... node scripts/gh-put.mjs <repo相对路径> [提交信息]
 */
import fs from 'node:fs';

const TOKEN = process.env.GH_TOKEN;
const OWNER = 'liq-f';
const REPO = 'TJcanvas';
const H = {
  Authorization: `Bearer ${TOKEN}`,
  Accept: 'application/vnd.github+json',
  'Content-Type': 'application/json',
  'User-Agent': 'TJCanvas-put',
};

const rel = process.argv[2];
const msg = process.argv[3] || `chore: 更新 ${rel}`;
if (!rel) throw new Error('缺少文件路径');
const content = fs.readFileSync(rel);
const url = `https://api.github.com/repos/${OWNER}/${REPO}/contents/${encodeURI(rel)}`;

// 拿现有 sha（不存在就是新建）
let sha;
const head = await fetch(url, { headers: H });
if (head.ok) sha = (await head.json()).sha;

const res = await fetch(url, {
  method: 'PUT',
  headers: H,
  body: JSON.stringify({
    message: msg,
    content: content.toString('base64'),
    ...(sha ? { sha } : {}),
  }),
});
const body = await res.json();
if (!res.ok) throw new Error(`${res.status} ${JSON.stringify(body).slice(0, 400)}`);
console.log('✓', rel, '→', body.commit.sha);
