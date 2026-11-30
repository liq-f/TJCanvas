import { connect, pageTarget } from './cdp.mjs';
import fs from 'node:fs';
const t = await pageTarget();
const c = await connect(t.webSocketDebuggerUrl);
await c.send('Runtime.enable');
for (const [cid, name] of [[117029, 'guangxue'], [115404, 'empty']]) {
  await c.send('Runtime.evaluate', { expression: `location.hash = '#/course/${cid}'` });
  await new Promise((r) => setTimeout(r, 2800));
  await c.send('Runtime.evaluate', { expression: "[...document.querySelectorAll('.tab')].find(b=>b.textContent.includes('签到'))?.click()" });
  await new Promise((r) => setTimeout(r, 4500));
  const txt = await c.send('Runtime.evaluate', {
    expression: "(document.querySelector('.fade-in')?.innerText||'').replace(/\\n+/g,' | ').slice(0,300)",
    returnByValue: true,
  });
  console.log(name, '=>', txt.result.value);
  const shot = await c.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(`shots/s_${name}.png`, Buffer.from(shot.data, 'base64'));
}
c.close();
