# -*- coding: utf-8 -*-
"""把用户提供的水墨插画做成「济课」应用图标。

插画原图是 1280x1920 的竖图，上半个是实景照片、下半个是水墨插画，
插画底部还压着「Tongji University」标题和右下角水印。这里：

1. 取出下半幅水墨插画，裁掉标题与水印所在的底部条带；
2. 按「整幅画放进图标」处理——不裁切建筑，而是等比缩到画布宽度的
   ART_FILL，居中放在同色宣纸底上，四边羽化融进纸面。
   这样两座塔楼的阶梯顶和柱廊两端都完整保留，观感像一张印在纸上的画。
3. 输出旧版方/圆图标、自适应前景、以及各尺寸预览。

自适应图标的 108dp 前景只有中间 72dp 是安全区（66.7%），
所以内容必须收在这个范围内，否则圆形遮罩会切掉塔楼顶部和柱廊两端。

不重画、不描摹，直接用原插画，保留它原有的笔触和水痕。
"""
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

S = 1024
SRC = 'assets/library-ink.png'   # 从用户图里切出来的水墨半幅，1280x960

# 插画里建筑的实际范围（量出来的，不是估的）
ART_X0, ART_X1 = 40, 1240          # 左右各留一点，避开树丛被切得太硬
ART_Y0, ART_Y1 = 0, 850            # 850 以下是标题区

ART_FILL = 0.86                    # 画幅宽度占画布的比例
FEATHER = 46                       # 四边羽化宽度，用来藏接缝
SAFE = 0.667                       # Android 自适应图标安全区（72/108）


def load_art():
    im = Image.open(SRC).convert('RGB')
    return im.crop((ART_X0, ART_Y0, ART_X1, ART_Y1))


def paper_color(art):
    """纸色取四边中位数，比取平均值稳，不会被零星深色像素带偏。"""
    a = np.asarray(art).astype(np.float32)
    edge = np.concatenate([
        a[:8].reshape(-1, 3), a[-8:].reshape(-1, 3),
        a[:, :8].reshape(-1, 3), a[:, -8:].reshape(-1, 3),
    ])
    return tuple(int(round(v)) for v in np.median(edge, axis=0))


def paper_canvas(size=S):
    """宣纸底：极轻的上下渐变，和插画纸色接得住。"""
    art = load_art()
    bg = paper_color(art)
    grad = Image.new('RGB', (1, size))
    gd = ImageDraw.Draw(grad)
    top = tuple(min(255, c + 3) for c in bg)
    bot = tuple(max(0, c - 7) for c in bg)
    for y in range(size):
        t = y / (size - 1)
        gd.point((0, y), tuple(int(top[i] + (bot[i] - top[i]) * t) for i in range(3)))
    return grad.resize((size, size), Image.BILINEAR)


def soft_alpha(w, h, f):
    """边缘 alpha≈0、向内 f 像素升到 255 的羽化蒙版。"""
    a = Image.new('L', (w, h), 0)
    d = ImageDraw.Draw(a)
    steps = max(2, f)
    for i in range(steps):
        v = int(255 * (i / steps) ** 1.25)
        d.rectangle([i, i, w - 1 - i, h - 1 - i], fill=v)
    return a.filter(ImageFilter.GaussianBlur(f * 0.16))


def tone(img, contrast=1.07, sat=1.10, lift=-3):
    """轻微提对比和饱和。

    插画本身是淡彩，直接缩到桌面尺寸会糊成一片米白，和浅色桌面背景分不开。
    只做很小的提升，不改变水彩的通透感。

    但对比度一提，纸面会被推到 255（实测 251,248,238 → 255,255,244），
    而启动图和图标底色用的还是原纸色，圆标就会比背景亮一档、露出一个圆。
    所以提完再把纸面平移回原色，差值只有个位数，观感上察觉不到。
    """
    a = np.asarray(img.convert('RGB')).astype(np.float32)
    paper = a[2, 2].copy()
    a = (a - 127.5) * contrast + 127.5 + lift
    g = a.mean(axis=2, keepdims=True)
    a = g + (a - g) * sat
    a += paper - a[2, 2]
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))


def ring(img, color=(150, 132, 104), alpha=52, width=3):
    """在圆形边缘加一道极淡的墨线。

    淡彩圆标在浅灰桌面上几乎看不出边界，一道发丝级的墨线能把它"压"住，
    也贴合水墨画的装裱感。只在圆形版上加，方形版不需要。
    """
    w, h = img.size
    layer = Image.new('RGBA', (w * 4, h * 4), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    r = (w * 4) / 2 - width * 2
    c = (w * 4) / 2
    d.ellipse([c - r, c - r, c + r, c + r], outline=color + (alpha,), width=width * 4)
    layer = layer.resize((w, h), Image.LANCZOS)
    out = img.convert('RGBA')
    out.alpha_composite(layer)
    return out


def compose():
    """整幅插画缩进画布，四边羽化融进宣纸底。"""
    art = load_art()
    aw, ah = art.size

    k = (ART_FILL * S) / aw
    nw, nh = int(round(aw * k)), int(round(ah * k))
    scaled = art.resize((nw, nh), Image.LANCZOS).convert('RGBA')
    scaled.putalpha(soft_alpha(nw, nh, FEATHER))

    canvas = paper_canvas()
    ox = (S - nw) // 2
    # 纵向略偏上：建筑重心在上半部，底部留白多一点才稳
    oy = int(round((S - nh) * 0.46))
    canvas.paste(scaled, (ox, oy), scaled)
    return canvas


def circle_mask(canvas, radius_frac):
    m = Image.new('L', (canvas * 4, canvas * 4), 0)
    d = ImageDraw.Draw(m)
    r = radius_frac * canvas * 4
    c = canvas * 4 / 2
    d.ellipse([c - r, c - r, c + r, c + r], fill=255)
    return m.resize((canvas, canvas), Image.LANCZOS)


def foreground():
    """自适应前景：108dp 画布，内容收进中间 SAFE 区域。

    Android 只会露出中间 72dp（圆形遮罩下更少），四周 18dp 是留给
    视差和形变的。所以内容必须收在 SAFE 内，否则塔顶和柱廊两端会被切。
    四周补宣纸色，纸色一致，补出来的边完全看不出来。
    """
    art = compose().convert('RGBA')
    inner = int(round(S * SAFE))
    small = art.resize((inner, inner), Image.LANCZOS)
    out = paper_canvas().convert('RGBA')
    off = (S - inner) // 2
    out.paste(small, (off, off))
    return out


def visible_crop(img, frac=SAFE):
    """把 108dp 前景裁成系统实际露出的部分，用来预览真实效果。"""
    w, h = img.size
    inner = int(round(w * frac))
    off = (w - inner) // 2
    return img.crop((off, off, off + inner, off + inner))


if __name__ == '__main__':
    os.makedirs('shots', exist_ok=True)

    master = tone(compose())
    master.save('shots/icon-master.png')
    print('master', master.size, 'paper', paper_color(load_art()))

    # 圆形版：直接圆裁同一张方图，不做二次缩放，避免细节错位
    rnd = master.convert('RGBA')
    rnd.putalpha(circle_mask(S, 0.5))
    rnd = ring(rnd)
    rnd.save('shots/icon-round.png')
    print('round', rnd.size)

    fg = tone(foreground())
    fg.save('shots/icon-foreground.png')
    print('foreground', fg.size)

    for size in (48, 72, 96):
        master.resize((size, size), Image.LANCZOS).save(f'shots/icon-preview-{size}.png')

    # 自适应图标三种遮罩预览：先裁到系统实际露出的 72dp，再套遮罩
    prev = Image.new('RGBA', (192 * 3 + 40, 192), (236, 232, 224, 255))
    src = visible_crop(fg, SAFE).resize((192, 192), Image.LANCZOS)

    circle = Image.new('RGBA', (192, 192), (0, 0, 0, 0))
    circle.paste(src, (0, 0), circle_mask(192, 0.5))

    squircle = Image.new('RGBA', (192, 192), (0, 0, 0, 0))
    m = Image.new('L', (768, 768), 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, 767, 767], radius=190, fill=255)
    squircle.paste(src, (0, 0), m.resize((192, 192), Image.LANCZOS))

    prev.paste(circle, (0, 0), circle)
    prev.paste(src, (212, 0))
    prev.paste(squircle, (424, 0), squircle)
    prev.save('shots/icon-adaptive-preview.png')

    print('previews done')
