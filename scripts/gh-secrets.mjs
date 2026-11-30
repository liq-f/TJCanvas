/**
 * 用 GitHub Actions Secrets API 写入签名相关 secret。
 * 需要 libsodium sealed box（tweetnacl-sealedbox-js）。
 */
import fs from 'node:fs';
import crypto from 'node:crypto';
import sealedbox from 'tweetnacl-sealedbox-js';

const TOKEN = process.env.GH_TOKEN;
const OWNER = 'liq-f';
const REPO = 'TJcanvas';

const H = {
  Authorization: `Bearer ${TOKEN}`,
  Accept: 'application/vnd.github+json',
  'Content-Type': 'application/json',
  'User-Agent': 'TJCanvas-secrets',
};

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

const jks = fs.readFileSync('keystore/tjcanvas.jks');
const keyInfo = await getPublicKey();

console.log('写入 secrets…');
await putSecret('TJCANVAS_KEYSTORE_BASE64', jks.toString('base64'), keyInfo);
await putSecret('TJCANVAS_STORE_PASSWORD', 'tjcanvas2026', keyInfo);
await putSecret('TJCANVAS_KEY_ALIAS', 'tjcanvas', keyInfo);
await putSecret('TJCANVAS_KEY_PASSWORD', 'tjcanvas2026', keyInfo);
console.log('完成');
