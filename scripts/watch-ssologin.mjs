import { connect } from './cdp.mjs';
const t0 = Date.now();
let dumped = false;
const iv = setInterval(async () => {
  try {
    const list = await (await fetch('http://127.0.0.1:9222/json/list')).json();
    for (const t of list) {
      if (dumped) break;
      if (t.url.includes('ssologin') || t.url.includes('1.tongji.edu.cn')) {
        if (t.url.includes('ssologin')) {
          dumped = true;
          console.log('FULL URL:', t.url);
          try {
            const c = await connect(t.webSocketDebuggerUrl);
            await c.send('Runtime.enable');
            const r = await c.send('Runtime.evaluate', { expression: `JSON.stringify({href:location.href, body:document.body.innerText.slice(0,300), ss:Object.keys(sessionStorage).map(k=>[k,String(sessionStorage.getItem(k)).slice(0,50)])})`, returnByValue: true });
            console.log('PAGE:', r.result?.value);
            c.close();
          } catch (e) { console.log('cdp err', String(e).slice(0,120)); }
        }
      }
    }
  } catch {}
  if (Date.now() - t0 > 40000) { clearInterval(iv); process.exit(0); }
}, 600);
