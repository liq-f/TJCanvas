import { chromium } from 'playwright-core';
const CHROME = 'C:/Users/李权峰/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe';
const b = await chromium.launch({ executablePath: CHROME, headless: true });
const p = await b.newPage({ userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36' });
await p.goto('https://iam.tongji.edu.cn/idp/oauth2/authorize?client_id=SYS20230086&redirect_uri=https%3A%2F%2Fcanvas.tongji.edu.cn%2Flogin%2Foauth2%2Fcallback&response_type=code&scope=openid+profile+email', { waitUntil: 'domcontentloaded', timeout: 45000 });
await p.waitForTimeout(1500);
// 1) does the real username require a captcha?
const r = await p.evaluate(async () => {
  const res = await fetch('/idp/displayVerificationCode.do', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
    body: 'username=2454436&authMethod=1',
  });
  const t = await res.text();
  return { status: res.status, body: t.slice(0, 200) };
});
console.log('captcha-check(real user):', JSON.stringify(r));
// 2) blur the username field the way a human does, then read yzm bar
await p.fill('input[name=j_username]', '2454436');
await p.evaluate(() => { const el = document.querySelector('input[name=j_username]'); el.dispatchEvent(new Event('blur')); el.onblur && el.onblur(); });
await p.waitForTimeout(2500);
const st = await p.evaluate(() => {
  const y = document.getElementById('yzm1Bar');
  return { yzm: y ? getComputedStyle(y).display : 'missing', img: document.getElementById('j_checkcodeImgCode1')?.src?.slice(0, 60) || null };
});
console.log('after blur:', JSON.stringify(st));
await b.close();
