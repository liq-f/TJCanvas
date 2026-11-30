import { chromium } from 'playwright-core';
const CHROME = 'C:/Users/李权峰/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe';
const b = await chromium.launch({ executablePath: CHROME, headless: true });
const p = await b.newPage({ userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36' });
const reqs = [];
p.on('request', r => { if (r.url().includes('AuthnEngine')) reqs.push({ method: r.method(), url: r.url(), body: (r.postData() || '').slice(0, 300) }); });
await p.goto('https://iam.tongji.edu.cn/idp/oauth2/authorize?client_id=SYS20230086&redirect_uri=https%3A%2F%2Fcanvas.tongji.edu.cn%2Flogin%2Foauth2%2Fcallback&response_type=code&scope=openid+profile+email', { waitUntil: 'domcontentloaded', timeout: 45000 });
await p.waitForTimeout(2000);
const r = await p.evaluate(() => {
  const u = document.querySelector('input[name="j_username"]');
  const pw = document.querySelector('input[name="j_password"]');
  u.value = '0000000000';
  pw.value = 'wrongpass123';
  try { window.doSubmit('j_username'); return 'called doSubmit'; }
  catch (e) { return 'err: ' + e.message; }
});
console.log('eval:', r);
await p.waitForTimeout(5000);
console.log('AuthnEngine requests:', JSON.stringify(reqs, null, 1).slice(0, 1500));
const msg = await p.evaluate(() => {
  const e = document.getElementById('errorDivMsg');
  const i = document.getElementById('infoDivMsg');
  return { err: e ? e.innerText.trim() : null, info: i ? i.innerText.trim() : null, url: location.href };
});
console.log('page:', JSON.stringify(msg));
await b.close();
