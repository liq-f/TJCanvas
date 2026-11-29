/**
 * 成绩单图片识别。
 *
 * App 里走原生插件 `TjOcr`（ML Kit 中文识别，模型打包在 APK 内，离线可用）；
 * 桌面端浏览器没有 OCR 能力，只提供「粘贴文本识别」。
 */
import { registerPlugin } from '@capacitor/core';
import { isNative } from './platform';
import { parseGradeText, dedupeParsed, type ParsedRow } from './gradeParse';

interface OcrPlugin {
  recognize(o: { base64: string }): Promise<{ text: string; blocks?: string[] }>;
}

const TjOcr = registerPlugin<OcrPlugin>('TjOcr');

export function ocrAvailable(): boolean {
  return isNative();
}

/**
 * 把 File 读成 base64（不带 data: 前缀）。
 *
 * 用 arrayBuffer 而不是 FileReader：WebView 里从相册拿到的 File 走 FileReader
 * 偶尔会直接报错（尤其是在 WebView 里被系统重新授权的 URI），arrayBuffer 更稳。
 */
export async function fileToBase64(file: File): Promise<string> {
  let buf: ArrayBuffer;
  try {
    buf = await file.arrayBuffer();
  } catch {
    throw new Error('读取图片失败，换一张图或重启 App 再试');
  }
  const bytes = new Uint8Array(buf);
  if (!bytes.length) throw new Error('这张图是空的，换一张试试');
  // 分块 btoa，避免超长字符串爆栈
  const CHUNK = 0x8000;
  let bin = '';
  for (let i = 0; i < bytes.length; i += CHUNK) {
    bin += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + CHUNK)));
  }
  return btoa(bin);
}

/** 识别一张成绩单截图，直接返回可导入的课程行 */
export async function recognizeGrades(file: File): Promise<{ rows: ParsedRow[]; text: string }> {
  if (!isNative()) throw new Error('图片识别只在 App 里可用，桌面端请用「粘贴文本」');
  const base64 = await fileToBase64(file);
  const r = await TjOcr.recognize({ base64 });
  const text = r.text || '';
  return { rows: dedupeParsed(parseGradeText(text)), text };
}

export { parseGradeText, dedupeParsed };
export type { ParsedRow };
