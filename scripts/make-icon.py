# 生成 Android 应用图标（自适应图标前景/背景 + 传统 mipmap 各密度 + 启动图）
#
# 图形：三层菱形叠成的「层叠」标志（Canvas 的层 / 课程层级）
# 参数统一由 layered_mark() 控制，避免前景与图标比例不一致。
from PIL import Image, ImageDraw
import os

BASE = 'android/app/src/main/res'
ACCENT = (76, 110, 245)
ACCENT2 = (109, 91, 208)
WHITE = (255, 255, 255)

# 三层菱形的几何比例：总高 / 菱形高 / 层间距
GAP_RATIO = 1.75   # 层间距 = h * GAP_RATIO
W_RATIO = 2.0      # 菱形宽 = h * W_RATIO（即高宽比 0.5，等轴测观感）


def lerp(a, b, t):
    return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))


def gradient_bg(S, radius_ratio=0.22):
    """左上 → 右下 的靛蓝渐变，圆角方形"""
    grad = Image.new('RGB', (S, S))
    gd = ImageDraw.Draw(grad)
    for y in range(S):
        gd.line([(0, y), (S, y)], fill=lerp(ACCENT, ACCENT2, y / (S - 1)))
    mask = Image.new('L', (S, S), 0)
    ImageDraw.Draw(mask).rounded_rectangle(
        [0, 0, S - 1, S - 1], radius=int(S * radius_ratio), fill=255
    )
    out = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    out.paste(grad, (0, 0), mask)
    return out


def layered_mark(S, total_h_ratio, lw_ratio, alphas=(255, 190, 130)):
    """透明画布上画「层叠」标志：顶部一个完整菱形，下面两层 V 形，
    与 App 内 rail 上的 logo（App.tsx 里的 SVG）保持一致。

    总高度 = S * total_h_ratio；菱形高宽比 0.5625（同 SVG 的 9:16）。
    """
    img = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)

    total_h = S * total_h_ratio
    h = total_h / 2.05           # 一个菱形高 + 两个 0.55h 的层间偏移
    w = h * (16 / 9)
    lw = max(3, int(S * lw_ratio))

    cx = cy = S / 2
    cy -= h * 0.55               # 让整体视觉居中（形状重心在 cy+0.55h）

    # 顶部完整菱形
    a = alphas[0]
    d.line(
        [(cx, cy - h / 2), (cx + w / 2, cy), (cx, cy + h / 2), (cx - w / 2, cy), (cx, cy - h / 2)],
        fill=WHITE + (a,),
        width=lw,
        joint='curve',
    )
    # 下面两层 V 形
    for k, a in enumerate(alphas[1:], start=1):
        oy = cy + k * h * 0.55
        d.line(
            [(cx - w / 2, oy), (cx, oy + h / 2), (cx + w / 2, oy)],
            fill=WHITE + (a,),
            width=lw,
            joint='curve',
        )
    return img


def save(img, path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    img.save(path, 'PNG')
    print('wrote', path, img.size)


# ---- 1) 自适应图标前景：透明底 + 白色三层菱形（落在 66% 安全区内） ----
fg = layered_mark(1024, total_h_ratio=0.52, lw_ratio=0.020)
for dens, size in [('mdpi', 108), ('hdpi', 162), ('xhdpi', 216), ('xxhdpi', 324), ('xxxhdpi', 432)]:
    save(fg.resize((size, size), Image.LANCZOS), f'{BASE}/mipmap-{dens}/ic_launcher_foreground.png')

# ---- 2) 自适应图标背景色 ----
bg_color = '#4C6EF5'
color_file = f'{BASE}/values/ic_launcher_background.xml'
if not os.path.exists(color_file):
    os.makedirs(os.path.dirname(color_file), exist_ok=True)
    with open(color_file, 'w', encoding='utf-8') as f:
        f.write('<?xml version="1.0" encoding="utf-8"?>\n<resources>\n')
        f.write(f'    <color name="ic_launcher_background">{bg_color}</color>\n</resources>\n')
    print('wrote', color_file)

# ---- 3) 传统图标（渐变圆角底 + 三层菱形） ----
for dens, size in [('mdpi', 48), ('hdpi', 72), ('xhdpi', 96), ('xxhdpi', 144), ('xxxhdpi', 192)]:
    # 用 4 倍尺寸绘制再缩小，保证小图标边缘干净
    big = 512
    icon = gradient_bg(big)
    mark = layered_mark(big, total_h_ratio=0.56, lw_ratio=0.026)
    icon.alpha_composite(mark)
    small = icon.resize((size, size), Image.LANCZOS)
    save(small, f'{BASE}/mipmap-{dens}/ic_launcher.png')
    save(small, f'{BASE}/mipmap-{dens}/ic_launcher_round.png')

# ---- 4) 启动图：暖灰底 + 居中圆角 logo ----
S = 1200
splash = Image.new('RGB', (S, S), (245, 244, 240))
logo_size = 380
logo = gradient_bg(logo_size, radius_ratio=0.26)
logo.alpha_composite(layered_mark(logo_size, total_h_ratio=0.56, lw_ratio=0.026))
splash.paste(logo, ((S - logo_size) // 2, (S - logo_size) // 2), logo)
save(splash, f'{BASE}/drawable/splash.png')
