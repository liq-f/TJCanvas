"""把 make-icon.py 产出的图装进 Android 工程的各密度资源。

输入（都由 make-icon.py 生成）
  shots/icon-master.png      1024 正方形水墨插画 —— 旧版方形图标、启动图
  shots/icon-round.png       1024 圆形版       —— 旧版圆形图标
  shots/icon-foreground.png  1024 满幅插画     —— 自适应图标前景

输出
  mipmap-*/ic_launcher.png            旧版方形（圆角 22%）
  mipmap-*/ic_launcher_round.png      旧版圆形
  mipmap-*/ic_launcher_foreground.png 自适应前景（108dp）
  drawable*/splash.png                启动图：宣纸底 + 居中校门
"""
from PIL import Image, ImageDraw
import os

ROOT = 'android/app/src/main/res'

MASTER = Image.open('shots/icon-master.png').convert('RGB')
ROUND = Image.open('shots/icon-round.png').convert('RGBA')
FG = Image.open('shots/icon-foreground.png').convert('RGBA')

# 启动图底色。必须和 icon-master 实际落笔的纸色完全一致（tone() 之后是
# (253,250,240)），否则圆标会在纯色背景上显出一个比背景亮一档的圆。
PAPER_TOP = (253, 250, 240)
PAPER_BOT = (253, 250, 240)

DENS = {
    'mdpi': 1.0,
    'hdpi': 1.5,
    'xhdpi': 2.0,
    'xxhdpi': 3.0,
    'xxxhdpi': 4.0,
}

SPLASH = {
    'drawable-port-mdpi': (320, 480),
    'drawable-port-hdpi': (480, 800),
    'drawable-port-xhdpi': (720, 1280),
    'drawable-port-xxhdpi': (960, 1600),
    'drawable-port-xxxhdpi': (1280, 1920),
    'drawable-land-mdpi': (480, 320),
    'drawable-land-hdpi': (800, 480),
    'drawable-land-xhdpi': (1280, 720),
    'drawable-land-xxhdpi': (1600, 960),
    'drawable-land-xxxhdpi': (1920, 1280),
    'drawable': (1200, 1200),
}


def rounded(im, radius_frac):
    w, h = im.size
    r = int(min(w, h) * radius_frac)
    mask = Image.new('L', (w * 4, h * 4), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, w * 4 - 1, h * 4 - 1], radius=r * 4, fill=255)
    mask = mask.resize((w, h), Image.LANCZOS)
    out = im.convert('RGBA')
    out.putalpha(mask)
    return out


def vgrad(w, h, top, bot):
    img = Image.new('RGB', (1, h), top)
    d = ImageDraw.Draw(img)
    for y in range(h):
        t = y / max(1, h - 1)
        d.point((0, y), tuple(int(top[i] + (bot[i] - top[i]) * t) for i in range(3)))
    return img.resize((w, h), Image.BILINEAR)


for dens, scale in DENS.items():
    d = os.path.join(ROOT, 'mipmap-' + dens)
    os.makedirs(d, exist_ok=True)

    legacy = int(round(48 * scale))
    master_small = MASTER.resize((legacy, legacy), Image.LANCZOS)
    rounded(master_small, 0.22).save(os.path.join(d, 'ic_launcher.png'))

    # 圆形图标用专门的圆形版，避免把方形图硬裁成圆
    ROUND.resize((legacy, legacy), Image.LANCZOS).save(os.path.join(d, 'ic_launcher_round.png'))

    # 自适应前景：满幅插画，系统按遮罩裁
    fg = int(round(108 * scale))
    FG.resize((fg, fg), Image.LANCZOS).save(os.path.join(d, 'ic_launcher_foreground.png'))

for folder, (w, h) in SPLASH.items():
    d = os.path.join(ROOT, folder)
    os.makedirs(d, exist_ok=True)
    bg = vgrad(w, h, PAPER_TOP, PAPER_BOT)
    side = int(min(w, h) * 0.44)
    # 用圆形版而不是圆角方版：Android 12+ 走 windowSplashScreenAnimatedIcon
    # 是圆的，两条路径要长得一样，否则同一台机器新旧系统启动画面不一致。
    icon = ROUND.resize((side, side), Image.LANCZOS)
    x = (w - side) // 2
    y = int(h * 0.5 - side * 0.58)
    bg.paste(icon, (x, y), icon)
    bg.save(os.path.join(d, 'splash.png'))

# 自适应图标底色：宣纸色，和插画纸面接得住
with open(os.path.join(ROOT, 'values', 'ic_launcher_background.xml'), 'w', encoding='utf-8') as f:
    f.write(
        '<?xml version="1.0" encoding="utf-8"?>\n'
        '<resources>\n'
        '    <color name="ic_launcher_background">#FBF8EE</color>\n'
        '</resources>\n'
    )

print('installed')
