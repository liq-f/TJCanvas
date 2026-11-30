import { connect, pageTarget } from './cdp.mjs';
import fs from 'node:fs';
const t = await pageTarget();
const c = await connect(t.webSocketDebuggerUrl);
await c.send('Runtime.enable');

// 滚到底看未签到那条
await c.send('Runtime.evaluate', { expression: "window.scrollTo(0, document.body.scrollHeight)" });
await new Promise((r) => setTimeout(r, 1500));
let shot = await c.send('Page.captureScreenshot', { format: 'png' });
fs.writeFileSync('shots/sign2.png', Buffer.from(shot.data, 'base64'));

// 再看一门没有签到的课
await c.send('Runtime.evaluate', { expression: "location.hash = '#/course/115404'" });
await new Promise((r) => setTimeout(r, 3000));
await c.send('Runtime.evaluate', { expression: "[...document.querySelectorAll('.tab')].find(b=>b.textContent.includes('签到'))?.click()" });
await new Promise((r) => setTimeout(r, 4000));
shot = await c.send('Page.captureScreenshot', { format: 'png' });
fs.writeFileSync('shots/sign3.png', Buffer.from(shot.data, 'base64'));
console.log('ok');
c.close();
