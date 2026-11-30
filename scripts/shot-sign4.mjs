import { connect, pageTarget } from './cdp.mjs';
import fs from 'node:fs';
const t = await pageTarget();
const c = await connect(t.webSocketDebuggerUrl);
await c.send('Runtime.enable');
for (const [cid, name] of [[115404, 'empty'], [116864, 'unnormal']]) {
  await c.send('Runtime.evaluate', { expression: `location.hash = '#/course/${cid}'` });
  await new Promise((r) => setTimeout(r, 2800));
  await c.send('Runtime.evaluate', { expression: "[...document.querySelectorAll('.tab')].find(b=>b.textContent.includes('签到'))?.click()" });
  await new Promise((r) => setTimeout(r, 4000));
  const txt = await c.send('Runtime.evaluate', {
    expression: "[...document.querySelectorAll('.card,.empty')].map(d=>d.innerText).join(' || ').slice(0,400)",
    returnByValue: true,
  });
  console.log(name, '=>', txt.result.value);
  const shot = await c.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(`shots/sign_${name}.png`, Buffer.from(shot.data, 'base64'));
}
c.close();
