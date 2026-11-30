"""把 shots/icon-master.png 装进 Android 工程的各密度资源。

- ic_launcher.png            旧版方形图标（圆角 22%）
- ic_launcher_round.png      圆形图标
- ic_launcher_foreground.png 自适应图标前景（满幅插画，系统按遮罩裁）
- splash.png                 启动图：品牌底色 + 居中校门
"""
from PIL import Image, ImageDraw
import os

ROOT = 'android/app/src/main/res'
MASTER = Image.open('shots/icon-master.png').convert('RGB')

BRAND_TOP = (18, 96, 168)
BRAND_BOT = (8, 56, 108)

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


def circle(im):
    w, h = im.size
    mask = Image.new('L', (w * 4, h * 4), 0)
    ImageDraw.Draw(mask).ellipse([0, 0, w * 4 - 1, h * 4 - 1], fill=255)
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
    circle(master_small).save(os.path.join(d, 'ic_launcher_round.png'))

    fg = int(round(108 * scale))
    MASTER.resize((fg, fg), Image.LANCZOS).convert('RGBA').save(
        os.path.join(d, 'ic_launcher_foreground.png')
    )

for folder, (w, h) in SPLASH.items():
    d = os.path.join(ROOT, folder)
    os.makedirs(d, exist_ok=True)
    bg = vgrad(w, h, BRAND_TOP, BRAND_BOT)
    side = int(min(w, h) * 0.42)
    icon = MASTER.resize((side, side), Image.LANCZOS)
    # 图标带一点圆角，放在正中偏上
    icon = rounded(icon, 0.24)
    x = (w - side) // 2
    y = int(h * 0.5 - side * 0.58)
    bg.paste(icon, (x, y), icon)
    bg.save(os.path.join(d, 'splash.png'))

print('installed')
