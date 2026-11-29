/**
 * 极简 HTML 白名单清洗。
 *
 * Canvas 的作业说明（assignment.description）是老师用富文本编辑器写的 HTML，
 * 里面什么都有：图片、附件链接、表格、偶尔还有 style/script。
 * 直接 innerHTML 会有 XSS 风险，全剥成纯文本又会把图片和表格丢掉——
 * 而同济很多作业的正文就是一张截图，剥完等于什么都没有。
 *
 * 所以这里按白名单保留排版标签，属性也只留 href/src/alt/title/colspan 等，
 * 事件属性、style、script、iframe 一律丢弃。
 */

const ALLOWED_TAGS = new Set([
  'P', 'BR', 'DIV', 'SPAN', 'STRONG', 'B', 'EM', 'I', 'U', 'S', 'DEL', 'INS',
  'UL', 'OL', 'LI', 'DL', 'DT', 'DD',
  'A', 'IMG', 'HR',
  'TABLE', 'THEAD', 'TBODY', 'TFOOT', 'TR', 'TD', 'TH', 'CAPTION', 'COLGROUP', 'COL',
  'CODE', 'PRE', 'BLOCKQUOTE', 'SUB', 'SUP', 'SMALL',
  'H1', 'H2', 'H3', 'H4', 'H5', 'H6',
  'FIGURE', 'FIGCAPTION',
]);

/** 整棵子树都要扔掉的标签（连内容一起） */
const DROP_TAGS = new Set([
  'SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'LINK', 'META', 'BASE',
  'FORM', 'INPUT', 'BUTTON', 'SELECT', 'TEXTAREA', 'VIDEO', 'AUDIO', 'SVG', 'CANVAS',
]);

const ALLOWED_ATTRS = new Set([
  'href', 'src', 'alt', 'title', 'colspan', 'rowspan', 'width', 'height', 'target', 'rel',
]);

const CANVAS_BASE = 'https://canvas.tongji.edu.cn';

function abs(u: string): string {
  const s = (u || '').trim();
  if (!s) return '';
  if (s.startsWith('//')) return `https:${s}`;
  if (s.startsWith('/')) return CANVAS_BASE + s;
  return s;
}

/** 只允许 http(s) 和 data:image，挡掉 javascript: / file: 之类 */
function safeUrl(u: string, forImage: boolean): string {
  const s = (u || '').trim();
  if (!s) return '';
  const lower = s.toLowerCase();
  if (lower.startsWith('javascript:') || lower.startsWith('vbscript:') || lower.startsWith('file:')) return '';
  if (lower.startsWith('data:')) return forImage && lower.startsWith('data:image/') ? s : '';
  if (!/^https?:\/\//i.test(s) && !s.startsWith('/') && !s.startsWith('//')) return '';
  return abs(s);
}

function cleanNode(el: Element) {
  for (const child of Array.from(el.children)) {
    const tag = child.tagName.toUpperCase();
    if (DROP_TAGS.has(tag)) {
      child.remove();
      continue;
    }
    if (!ALLOWED_TAGS.has(tag)) {
      // 不在白名单里的容器（如 <font>、<center>）拆开保留文字
      const parent = child.parentNode;
      if (parent) {
        while (child.firstChild) parent.insertBefore(child.firstChild, child);
        parent.removeChild(child);
      }
      continue;
    }
    const isImg = tag === 'IMG';
    const isLink = tag === 'A';
    for (const attr of Array.from(child.attributes)) {
      const name = attr.name.toLowerCase();
      if (!ALLOWED_ATTRS.has(name)) {
        child.removeAttribute(attr.name);
        continue;
      }
      if (name === 'href' || name === 'src') {
        const v = safeUrl(attr.value, isImg);
        if (!v) child.removeAttribute(attr.name);
        else child.setAttribute(name, v);
      }
    }
    if (isImg) {
      // Canvas 的懒加载图常把真地址放在 data-api-endpoint / data-src
      if (!child.getAttribute('src')) {
        const raw =
          child.getAttribute('data-src') ||
          child.getAttribute('data-api-endpoint') ||
          child.getAttribute('data-preview-url') ||
          '';
        const v = safeUrl(raw, true);
        if (v) child.setAttribute('src', v);
      }
      child.setAttribute('loading', 'lazy');
      child.removeAttribute('loading');
    }
    if (isLink) {
      child.setAttribute('target', '_blank');
      child.setAttribute('rel', 'noreferrer');
    }
    cleanNode(child);
  }
}

export function sanitizeHtml(html: string): string {
  const raw = (html || '').trim();
  if (!raw) return '';
  let doc: Document;
  try {
    doc = new DOMParser().parseFromString(`<div id="__r">${raw}</div>`, 'text/html');
  } catch {
    return '';
  }
  const root = doc.getElementById('__r');
  if (!root) return '';
  cleanNode(root);
  return root.innerHTML.trim();
}

/** 从 HTML 里挑出所有 Canvas 图片地址（供上层换成内联 data URL） */
export function canvasImageUrls(html: string): string[] {
  if (!html) return [];
  try {
    const doc = new DOMParser().parseFromString(`<div id="__r">${html}</div>`, 'text/html');
    const root = doc.getElementById('__r');
    if (!root) return [];
    const out: string[] = [];
    for (const img of Array.from(root.querySelectorAll('img'))) {
      const src = img.getAttribute('src') || '';
      if (src && /^https:\/\/canvas\.tongji\.edu\.cn\//i.test(src)) out.push(src);
    }
    return Array.from(new Set(out));
  } catch {
    return [];
  }
}

/** 纯文本预览（列表里用，不要排版） */
export function htmlToText(html: string): string {
  const s = sanitizeHtml(html)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|tr|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>/g, '');
  const div = document.createElement('div');
  div.innerHTML = s;
  return (div.textContent || '')
    .replace(/\u00a0/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
