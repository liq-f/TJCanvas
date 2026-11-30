import { connect, pageTarget } from './cdp.mjs';
const t = await pageTarget();
const c = await connect(t.webSocketDebuggerUrl);
await c.send('Runtime.enable');
await c.send('Runtime.evaluate', { expression: "location.hash = '#/course/117029'" });
await new Promise((r) => setTimeout(r, 3000));
await c.send('Runtime.evaluate', { expression: "[...document.querySelectorAll('.tab')].find(b=>b.textContent.includes('签到'))?.click()" });
await new Promise((r) => setTimeout(r, 4000));
const r = await c.send('Runtime.evaluate', { expression: `(() => {
  const rows = [...document.querySelectorAll('.card > div')].filter(d => d.textContent.includes('次点名'));
  return JSON.stringify(rows.map(d => ({ t: d.innerText.replace(/\\n/g,' | '), tone: d.querySelector('.pill')?.getAttribute('data-tone') })), null, 0);
})()`, returnByValue: true });
console.log(r.result.value);
c.close();
