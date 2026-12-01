/**
 * 用 GitHub Actions Secrets API 写入签名相关 secret。
 * 需要 libsodium sealed box（tweetnacl-sealedbox-js，装在 .toolchain/nodetmp/）。
 *
 * 密码来源优先级：
 *   1. 环境变量 TJCANVAS_STORE_PASSWORD / TJCANVAS_KEY_PASSWORD
 *   2. android/local.properties 里的同名 key
 *   3. .rmtest/newpass.txt（本地临时文件，已 gitignore）
 *
 * 用法：
 *   GH_TOKEN=... node scripts/gh-secrets.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import sealedbox from 'tweetnacl-sealedbox-js';

const TOKEN = process.env.GH_TOKEN;
const OWNER = 'liq-f';
const REPO = 'TJCanvas';

if (!TOKEN) {
  console.error('缺少 GH_TOKEN');
  process.exit(1);
}

const H = {
  Authorization: `Bearer ${TOKEN}`,
  Accept: 'application/vnd.github+json',
  'Content-Type': 'application/json',
  'User-Agent': 'TJCanvas-secrets',
};

/** 从 android/local.properties 读一个 key */
function readLocalProps() {
  const p = 'android/local.properties';
  const out = {};
  if (!fs.existsSync(p)) return out;
  for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([^#=]+?)\s*=\s*(.*)$/.exec(line);
    if (m) out[m[1]] = m[2].trim();
  }
  return out;
}

const localProps = readLocalProps();

function pick(envName, fallbackFile) {
  const v = process.env[envName] || localProps[envName];
  if (v) return v;
  if (fallbackFile && fs.existsSync(fallbackFile)) {
    return fs.readFileSync(fallbackFile, 'utf8').replace(/[\r\n]/g, '').trim();
  }
  throw new Error(`拿不到 ${envName}：环境变量、android/local.properties、.rmtest/newpass.txt 都没有`);
}

async function getPublicKey() {
  const res = await fetch(`https://api.github.com/repos/${OWNER}/${REPO}/actions/secrets/public-key`, { headers: H });
  if (!res.ok) throw new Error(`public-key ${res.status} ${await res.text()}`);
  return res.json();
}

async function putSecret(name, value, keyInfo) {
  const message = Buffer.from(value, 'utf8');
  const key = Buffer.from(keyInfo.key, 'base64');
  const sealed = sealedbox.seal(message, key);
  const res = await fetch(`https://api.github.com/repos/${OWNER}/${REPO}/actions/secrets/${name}`, {
    method: 'PUT',
    headers: H,
    body: JSON.stringify({ encrypted_value: Buffer.from(sealed).toString('base64'), key_id: keyInfo.key_id }),
  });
  if (res.status !== 201 && res.status !== 204) {
    throw new Error(`${name}: ${res.status} ${await res.text()}`);
  }
  console.log(`  ✓ ${name}`);
}

const storePass = pick('TJCANVAS_STORE_PASSWORD', '.rmtest/newpass.txt');
const keyPass = process.env.TJCANVAS_KEY_PASSWORD || localProps.TJCANVAS_KEY_PASSWORD || storePass;
const alias = process.env.TJCANVAS_KEY_ALIAS || localProps.TJCANVAS_KEY_ALIAS || 'tjcanvas';

const ksPath = process.env.TJCANVAS_KEYSTORE || 'keystore/tjcanvas.jks';
if (!fs.existsSync(ksPath)) throw new Error(`找不到 keystore: ${ksPath}`);
const jks = fs.readFileSync(ksPath);

const keyInfo = await getPublicKey();

console.log(`写入 secrets（keystore ${path.basename(ksPath)}, ${jks.length} 字节）…`);
await putSecret('TJCANVAS_KEYSTORE_BASE64', jks.toString('base64'), keyInfo);
await putSecret('TJCANVAS_STORE_PASSWORD', storePass, keyInfo);
await putSecret('TJCANVAS_KEY_ALIAS', alias, keyInfo);
await putSecret('TJCANVAS_KEY_PASSWORD', keyPass, keyInfo);
console.log('完成');
