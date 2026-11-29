/**
 * 主题：明暗（auto/light/dark）× 配色（palette）。
 *
 * 配色只描述色相与饱和度，具体明度由明暗模式决定，这样加一套配色
 * 只要写三个数字，深色模式自动跟着变，不用维护两份色板。
 */

export type PaletteId = 'tongji' | 'brick' | 'pine' | 'indigo' | 'ink' | 'amber';

export type Palette = {
  id: PaletteId;
  name: string;
  desc: string;
  /** 主色相 */
  hue: number;
  /** 渐变里的第二色相 */
  hue2: number;
  sat: number;
};

export const PALETTES: Palette[] = [
  {
    id: 'tongji',
    name: '同济蓝',
    desc: '校徽同款深蓝',
    hue: 211,
    hue2: 232,
    sat: 78,
  },
  {
    id: 'brick',
    name: '文远红',
    desc: '老楼红砖，暖一些',
    hue: 8,
    hue2: 24,
    sat: 64,
  },
  {
    id: 'pine',
    name: '松林绿',
    desc: '四平路的梧桐',
    hue: 160,
    hue2: 176,
    sat: 46,
  },
  {
    id: 'indigo',
    name: '夜航紫',
    desc: '图书馆的靛蓝',
    hue: 250,
    hue2: 276,
    sat: 56,
  },
  {
    id: 'ink',
    name: '水墨灰',
    desc: '几乎无彩色',
    hue: 220,
    hue2: 220,
    sat: 12,
  },
  {
    id: 'amber',
    name: '秋日橙',
    desc: '嘉定的落叶',
    hue: 30,
    hue2: 46,
    sat: 72,
  },
];

export const DEFAULT_PALETTE: PaletteId = 'tongji';

export function isPalette(v: unknown): v is PaletteId {
  return typeof v === 'string' && PALETTES.some((p) => p.id === v);
}

export function paletteOf(v: unknown): Palette {
  return PALETTES.find((p) => p.id === v) || PALETTES[0];
}

/** 把主题写到 <html> 上，CSS 里的 [data-theme] / [data-palette] 选择器负责换色 */
export function applyTheme(theme: string | undefined, palette: string | undefined): void {
  const root = document.documentElement;
  const nextTheme = theme || 'auto';
  const nextPalette = isPalette(palette) ? palette : DEFAULT_PALETTE;
  const changed =
    root.dataset.palette !== undefined &&
    (root.dataset.palette !== nextPalette || root.dataset.theme !== nextTheme);

  // 只在换色那一刻给整棵树加过渡，避免平时每个 hover 都被拖慢
  if (changed) {
    root.classList.add('pal-switching');
    window.setTimeout(() => root.classList.remove('pal-switching'), 320);
  }

  root.dataset.theme = nextTheme;
  root.dataset.palette = nextPalette;
  // 让系统 UI（滚动条、表单控件）跟着换，深色模式下不会闪白
  const dark =
    root.dataset.theme === 'dark' ||
    (root.dataset.theme === 'auto' &&
      window.matchMedia?.('(prefers-color-scheme: dark)').matches);
  root.style.colorScheme = dark ? 'dark' : 'light';
}

/** 设置页色卡用的颜色（和 CSS 里的推导保持一致） */
export function paletteSwatch(p: Palette): { solid: string; soft: string } {
  return {
    solid: `hsl(${p.hue} ${p.sat}% 40%)`,
    soft: `hsl(${p.hue} ${p.sat}% 92%)`,
  };
}
