import { connect } from './cdp.mjs';
const want = process.argv[2] || '1.tongji';
const t0 = Date.now();
let done = false;
const iv = setInterval(async () => {
  try {
    const list = await (await fetch('http://127.0.0.1:9222/json/list')).json();
    for (const t of list) {
      if (done) break;
      if (t.url.includes(want)) {
        done = true;
        console.log('URL:', t.url.slice(0, 220));
        try {
          const c = await connect(t.webSocketDebuggerUrl);
          await c.send('Runtime.enable');
          const r = await c.send('Runtime.evaluate', { expression: `JSON.stringify({href:location.href.slice(0,200), title:document.title, text:document.body.innerText.replace(/\\s+/g,' ').slice(0,500), forms:[...document.forms].map(f=>f.id+':'+f.action.slice(0,60))})`, returnByValue: true });
          console.log('PAGE:', r.result?.value);
          c.close();
        } catch (e) { console.log('cdp err', String(e).slice(0,150)); }
      }
    }
  } catch {}
  if (Date.now() - t0 > 35000) { clearInterval(iv); process.exit(0); }
}, 500);
