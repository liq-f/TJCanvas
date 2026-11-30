/**
 * 通过 GitHub REST API 把当前仓库内容推上去。
 * 背景：这台机器访问 github.com:443 会被重置，只有 api.github.com 可达，
 * 所以不能用 git push，只能走 Git Data API（blobs → tree → commit → ref）。
 */
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const TOKEN = process.env.GH_TOKEN;
const OWNER = 'liq-f';
const REPO = 'TJcanvas';
const API = `https://api.github.com/repos/${OWNER}/${REPO}`;

const H = {
  Authorization: `Bearer ${TOKEN}`,
  Accept: 'application/vnd.github+json',
  'Content-Type': 'application/json',
  'User-Agent': 'TJCanvas-uploader',
};

async function call(url, init = {}, retries = 3) {
  for (let i = 0; i < retries; i++) {
    try {
      const res = await fetch(url, { ...init, headers: { ...H, ...(init.headers || {}) } });
      const text = await res.text();
      let body = null;
      try {
        body = JSON.parse(text);
      } catch {
        body = text;
      }
      if (res.status >= 400) {
        throw new Error(`${res.status} ${url}\n${typeof body === 'string' ? body.slice(0, 300) : JSON.stringify(body).slice(0, 400)}`);
      }
      return body;
    } catch (e) {
      if (i === retries - 1) throw e;
      await new Promise((r) => setTimeout(r, 1200 * (i + 1)));
    }
  }
}

const files = execSync('git ls-files -z', { encoding: 'utf8' })
  .split('\0')
  .filter(Boolean);

console.log(`共 ${files.length} 个文件`);

const tree = [];
let n = 0;
for (const rel of files) {
  const buf = fs.readFileSync(rel);
  const isText = /\.(ts|tsx|js|mjs|json|css|html|md|yml|yaml|xml|gradle|properties|java|txt|svg)$/i.test(rel);
  const blob = await call(`${API}/git/blobs`, {
    method: 'POST',
    body: JSON.stringify({
      content: isText ? buf.toString('utf8') : buf.toString('base64'),
      encoding: isText ? 'utf-8' : 'base64',
    }),
  });
  tree.push({ path: rel, mode: '100644', type: 'blob', sha: blob.sha });
  n++;
  if (n % 20 === 0) console.log(`  已上传 ${n}/${files.length}`);
}

console.log('创建 tree…');
const newTree = await call(`${API}/git/trees`, {
  method: 'POST',
  body: JSON.stringify({ tree }),
});

console.log('创建 commit…');
const msg = execSync('git log -1 --pretty=%B', { encoding: 'utf8' }).trim();
const commit = await call(`${API}/git/commits`, {
  method: 'POST',
  body: JSON.stringify({
    message: `${msg}\n\n(源码快照自本地仓库 ${execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim()})`,
    tree: newTree.sha,
  }),
});

console.log('更新 ref refs/heads/main…');
let refExists = true;
try {
  await call(`${API}/git/ref/heads/main`);
} catch {
  refExists = false;
}
if (refExists) {
  await call(`${API}/git/refs/heads/main`, {
    method: 'PATCH',
    body: JSON.stringify({ sha: commit.sha, force: true }),
  });
} else {
  await call(`${API}/git/refs`, {
    method: 'POST',
    body: JSON.stringify({ ref: 'refs/heads/main', sha: commit.sha }),
  });
}

console.log('完成：', commit.sha);
