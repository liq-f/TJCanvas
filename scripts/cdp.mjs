// 极简 CDP 客户端：Node 22+ 自带全局 WebSocket，用来直接驱动模拟器里 App 的 WebView
export async function connect(url) {
  const ws = new WebSocket(url);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = (e) => rej(new Error('ws error')); });
  let id = 0;
  const pending = new Map();
  const handlers = new Map();
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { res, rej } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) rej(new Error(JSON.stringify(msg.error)));
      else res(msg.result);
      return;
    }
    if (msg.method) {
      const hs = handlers.get(msg.method);
      if (hs) for (const h of hs) h(msg.params);
    }
  };
  const on = (method, fn) => {
    if (!handlers.has(method)) handlers.set(method, []);
    handlers.get(method).push(fn);
  };
  const send = (method, params = {}) => new Promise((res, rej) => {
    const i = ++id;
    pending.set(i, { res, rej });
    ws.send(JSON.stringify({ id: i, method, params }));
  });
  return { send, on, close: () => ws.close() };
}
// 一次能列出多个 page target：App 自己的 https://localhost，以及录课平台的 WebShellActivity。
// 默认挑 App 主页面，否则会连到录课窗口上。
export async function pageTarget(port = 9222, match = /localhost/) {
  const r = await fetch(`http://127.0.0.1:${port}/json/list`);
  const list = await r.json();
  const pages = list.filter((t) => t.type === 'page');
  return pages.find((t) => match.test(t.url || '')) || pages[0];
}
