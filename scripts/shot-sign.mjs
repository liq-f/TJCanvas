import { connect, pageTarget } from './cdp.mjs';
import fs from 'node:fs';
const t = await pageTarget();
const c = await connect(t.webSocketDebuggerUrl);
await c.send('Runtime.enable');

// 直接跳课程详情，点「签到」标签
await c.send('Runtime.evaluate', { expression: "location.hash = '#/course/117029'" });
await new Promise((r) => setTimeout(r, 3500));

const expr = `(async () => {
  const btns = [...document.querySelectorAll('.tab')];
  const labels = btns.map(b => b.textContent.trim());
  const sign = btns.find(b => b.textContent.includes('签到'));
  if (sign) sign.click();
  return JSON.stringify({ labels });
})()`;
const r = await c.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
console.log('tabs:', r.result.value);

await new Promise((res) => setTimeout(res, 5000));
const shot = await c.send('Page.captureScreenshot', { format: 'png' });
fs.writeFileSync('shots/sign1.png', Buffer.from(shot.data, 'base64'));
const txt = await c.send('Runtime.evaluate', {
  expression: "document.querySelector('.fade-in')?.innerText?.slice(0,900) || 'none'",
  returnByValue: true,
});
fs.writeFileSync('.rmtest/sign_text.txt', txt.result.value || '', 'utf8');
console.log('shot saved');
c.close();
