/**
 * 作业正文里的图片/附件都要带登录态才能取到。
 *
 * 两种环境的限制不一样：
 *  - 桌面端只有访问令牌，`<img>` 请求带不上 Authorization，走后端 `/api/proxy`。
 *  - App 里虽然是同一个 WebView，但页面跑在 `https://localhost`，到 canvas 属于
 *    跨站子资源请求，浏览器不会带上 SameSite=Lax 的会话 Cookie，图片就成裂图。
 *    所以 App 内改用 CapacitorHttp（原生请求，不受 CORS/SameSite 限制）把图片
 *    取回来，转成 data URL 再塞进 <img>。
 */
import { CapacitorHttp } from '@capacitor/core';
import { isNative } from './platform';
import { getSession } from './nativeApi';

const CANVAS_ORIGIN = 'https://canvas.tongji.edu.cn/';

/** 已经取回来的图片，避免重复请求（键是原始地址） */
const memo = new Map<string, string>();

function mimeOf(headers: Record<string, string> | undefined, fallback = 'image/png'): string {
  if (!headers) return fallback;
  const k = Object.keys(headers).find((x) => x.toLowerCase() === 'content-type');
  const v = k ? headers[k] : '';
  return v && v.startsWith('image/') ? v.split(';')[0] : fallback;
}

/**
 * 把一个需要登录态的地址换成当前环境能直接渲染的地址。
 * 取不到就返回空串，调用方负责降级（显示链接或占位）。
 */
export async function assetSrc(url: string): Promise<string> {
  if (!url) return '';
  if (!isNative()) {
    return url.startsWith(CANVAS_ORIGIN) ? `/api/proxy?url=${encodeURIComponent(url)}` : url;
  }
  if (!url.startsWith(CANVAS_ORIGIN)) return url;
  const hit = memo.get(url);
  if (hit) return hit;

  try {
    const session = await getSession();
    const cookie = session?.[CANVAS_ORIGIN] || '';
    const res = await CapacitorHttp.get({
      url,
      headers: { Cookie: cookie, Accept: 'image/*,*/*' },
      responseType: 'arraybuffer',
      connectTimeout: 15000,
      readTimeout: 25000,
    });
    if (res.status !== 200 || !res.data) return '';
    const b64 = String(res.data);
    if (!b64 || b64.length < 32) return '';
    const src = `data:${mimeOf(res.headers as Record<string, string>)};base64,${b64}`;
    memo.set(url, src);
    return src;
  } catch {
    return '';
  }
}

/** 批量替换一段 HTML 里的 <img src>，返回替换后的 HTML */
export async function inlineImages(html: string): Promise<string> {
  if (!html) return '';
  const doc = new DOMParser().parseFromString(`<div id="r">${html}</div>`, 'text/html');
  const imgs = Array.from(doc.querySelectorAll('img'));
  if (!imgs.length) return html;
  await Promise.all(
    imgs.map(async (img) => {
      const raw = img.getAttribute('src') || '';
      const src = await assetSrc(raw);
      if (src) img.setAttribute('src', src);
      else img.setAttribute('data-broken', 'true');
    })
  );
  const root = doc.getElementById('r');
  return root ? root.innerHTML : html;
}
