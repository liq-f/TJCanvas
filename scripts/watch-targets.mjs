const seen = new Set();
const t0 = Date.now();
const iv = setInterval(async () => {
  try {
    const r = await fetch('http://127.0.0.1:9222/json/list');
    const list = await r.json();
    for (const t of list) {
      const key = t.url.slice(0, 200);
      if (!seen.has(key)) { seen.add(key); console.log(((Date.now()-t0)/1000).toFixed(1)+'s', '|', t.title.slice(0,25), '|', key); }
    }
  } catch {}
  if (Date.now() - t0 > Number(process.argv[2] || 45000)) { clearInterval(iv); process.exit(0); }
}, 700);
