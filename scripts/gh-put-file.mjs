// 用 Contents API 逐文件更新（github.com:443 不通时唯一可用的推送方式）
// 用法: node scripts/gh-put-file.mjs <本地路径> <仓库路径> "<commit message>" [remote_sha]
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const [local, repoPath, msg, shaArg] = process.argv.slice(2);
if (!local || !repoPath || !msg) {
  console.error('用法: node scripts/gh-put-file.mjs <本地> <仓库路径> "<msg>" [remote_sha]');
  process.exit(1);
}

const TOKEN = process.env.GH_TOKEN;
if (!TOKEN) {
  console.error('缺少 GH_TOKEN');
  process.exit(1);
}

const OWNER = 'liq-f';
const REPO = 'TJCanvas';
const API = `https://api.github.com/repos/${OWNER}/${REPO}/contents/${repoPath}`;

async function api(url, init = {}) {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `token ${TOKEN}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'jike-release',
      ...(init.headers || {}),
    },
  });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: res.status, json };
}

// 已有文件的 sha 必须带上，否则 GitHub 会拒绝覆盖
let sha = shaArg;
if (!sha) {
  const cur = await api(`${API}?ref=main`);
  if (cur.status === 200 && cur.json?.sha) sha = cur.json.sha;
}

const content = readFileSync(local).toString('base64');
const body = { message: msg, content, branch: 'main' };
if (sha) body.sha = sha;

const r = await api(API, { method: 'PUT', body: JSON.stringify(body) });
if (r.status >= 400) {
  console.error('失败', r.status, JSON.stringify(r.json).slice(0, 400));
  process.exit(1);
}
console.log('OK', r.json.commit?.sha?.slice(0, 7), repoPath);
