import { chromium } from 'playwright-core';
const CHROME = 'C:/Users/李权峰/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe';
const b = await chromium.launch({ executablePath: CHROME, headless: true });
const p = await b.newPage({ userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36' });
await p.goto('https://iam.tongji.edu.cn/idp/oauth2/authorize?client_id=SYS20230086&redirect_uri=https%3A%2F%2Fcanvas.tongji.edu.cn%2Flogin%2Foauth2%2Fcallback&response_type=code&scope=openid+profile+email', { waitUntil: 'domcontentloaded', timeout: 45000 });
await p.waitForTimeout(2500);
const info = await p.evaluate(() => ({
  url: location.href,
  doSubmit: typeof window.doSubmit,
  encryptByRSA: typeof window.encryptByRSA,
  JSEncrypt: typeof window.JSEncrypt,
  validateLoginFields: typeof window.validateLoginFields,
  saveupForm: typeof window.saveupForm,
  namepass_post: typeof window.namepass_post,
  hasForm: !!document.getElementById('authen1Form'),
  action: document.getElementById('authen1Form')?.getAttribute('action') || null,
  pwdMaxLen: document.querySelector('input[name=j_password]')?.getAttribute('maxlength') || null,
  yzmVisible: (() => { const y = document.getElementById('yzm1Bar'); return y ? getComputedStyle(y).display : 'missing'; })(),
  tabs: [...document.querySelectorAll('.tabCon')].map(e => e.id + ':' + getComputedStyle(e).display),
}));
console.log(JSON.stringify(info, null, 1));
// try encryption locally
const enc = await p.evaluate(() => {
  try { const v = window.encryptByRSA('test123'); return { ok: true, len: v.length, head: v.slice(0, 20) }; }
  catch (e) { return { ok: false, err: String(e) }; }
});
console.log('encrypt:', JSON.stringify(enc));
await b.close();
