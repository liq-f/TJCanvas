"""生成济课（TJCanvas）应用图标：同济四平路校区正门。

设计依据
  · 门楼形制取自四平路 1239 号正门实景：薄檐板出挑、通长横梁、中央「同济大学」石匾、
    两侧浮雕花板、四根粗方柱夹三个门洞（中洞宽、两侧窄）、柱础外扩
  · 配色取自同济官网视觉：#0B5AA8 同济蓝为主，亮部 #176EBE、暗部 #06386B；
    #F4792C 同济橙只用在门洞里透出的暖光上，不抢主体
  · 白石门楼靠明度差立起来：受光面近白、侧面压灰、柱础压深，不用描边
  · 三个门洞都透出校园里的暖光，中洞最亮、能看见一条往里去的路

三种输出
  shots/icon-master.png      1024 方形满幅（旧版图标、启动图）
  shots/icon-round.png       1024 圆形版（旧版 ic_launcher_round）
  shots/icon-foreground.png  1024 透明前景（自适应图标；门楼对角线恰好落在 72dp 安全圆内）
"""
from PIL import Image, ImageDraw, ImageFilter
import math

S = 1024
SS = 4
W = S * SS

# ---------- 同济蓝 ----------
BLUE_HI = (23, 110, 190)     # #176EBE
BLUE = (11, 90, 168)         # #0B5AA8 同济蓝
BLUE_MID = (10, 74, 140)     # #0A4A8C
BLUE_DEEP = (6, 56, 107)     # #06386B
ORANGE = (244, 121, 44)      # #F4792C 同济橙

# ---------- 白石 ----------
STONE_HI = (255, 254, 251)
STONE = (247, 245, 239)
STONE_MID = (232, 229, 219)
STONE_DARK = (206, 202, 189)
STONE_DEEP = (172, 167, 151)
SEAM = (221, 217, 205)
ENGRAVE = (146, 141, 125)

# ---------- 门洞里的暖光 ----------
WARM_DEEP = (108, 74, 44)
WARM_MID = (206, 152, 96)
WARM_LIT = (255, 226, 186)
WARM_HOT = (255, 244, 224)


def px(v):
    return v * W


def lerp(a, b, t):
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(3))


def vgrad(w, h, top, bot):
    img = Image.new('RGB', (1, h), top)
    d = ImageDraw.Draw(img)
    for y in range(h):
        d.point((0, y), lerp(top, bot, y / max(1, h - 1)))
    return img.resize((w, h), Image.BILINEAR)


def radial_glow(cx, cy, radius, color, peak):
    """一团柔和的径向光。"""
    small = 256
    img = Image.new('L', (small, small), 0)
    d = ImageDraw.Draw(img)
    steps = 64
    for i in range(steps, 0, -1):
        t = i / steps
        a = int(peak * (1 - t) ** 2)
        r = small / 2 * t
        d.ellipse([small / 2 - r, small / 2 - r, small / 2 + r, small / 2 + r], fill=a)
    img = img.resize((int(radius * 2), int(radius * 2)), Image.BILINEAR)
    img = img.filter(ImageFilter.GaussianBlur(radius * 0.06))
    layer = Image.new('RGBA', (W, W), (0, 0, 0, 0))
    solid = Image.new('RGBA', img.size, color + (255,))
    solid.putalpha(img)
    layer.paste(solid, (int(cx - radius), int(cy - radius)))
    return layer


# ---------- 门楼几何（0~1） ----------
OUT_L, OUT_R = 0.055, 0.945
CAP_T, CAP_B = 0.226, 0.272
BEAM_T, BEAM_B = 0.272, 0.494
BASE_Y = 0.838
CAP_OVER = 0.011

# 从左往右：外柱 侧洞 内柱 中洞 内柱 侧洞 外柱
SEG = [
    ('pier', 0.118),   # 外柱
    ('open', 0.079),   # 侧洞
    ('pier', 0.098),   # 内柱
    ('open', 0.320),   # 中洞
    ('pier', 0.098),
    ('open', 0.079),
    ('pier', 0.118),
]
_span = sum(w for _, w in SEG)
_k = (OUT_R - OUT_L) / _span
PIERS, OPENINGS = [], []
_x = OUT_L
for kind, w in SEG:
    w *= _k
    if kind == 'pier':
        PIERS.append((_x, _x + w))
    else:
        OPENINGS.append((_x, _x + w))
    _x += w
OPEN_SM_1, OPEN_BIG, OPEN_SM_2 = OPENINGS

PLAQUE_L = OPEN_BIG[0] + 0.018
PLAQUE_R = OPEN_BIG[1] - 0.018
PLAQUE_T = BEAM_T + 0.029
PLAQUE_B = BEAM_B - 0.029


def bg_layer():
    img = vgrad(W, W, BLUE_HI, BLUE_DEEP).convert('RGBA')
    # 门楼背后一团光，把主体从底色里托出来
    img.alpha_composite(radial_glow(0.5 * W, 0.40 * W, 0.66 * W, (78, 158, 230), 104))
    return img


def ground_layer():
    """门前地面：比背景更沉，中央有一片门楼透下来的暖光。"""
    g = Image.new('RGBA', (W, W), (0, 0, 0, 0))
    d = ImageDraw.Draw(g, 'RGBA')
    top = px(BASE_Y)
    steps = 120
    for i in range(steps):
        t = i / (steps - 1)
        yy = top + (W - top) * t
        c = lerp(BLUE_MID, BLUE_DEEP, t ** 0.8)
        d.rectangle([0, yy, W, yy + (W - top) / steps + 2], fill=c + (255,))
    g.alpha_composite(
        radial_glow(0.5 * W, px(BASE_Y) + 0.028 * W, 0.34 * W, (150, 190, 235), 62)
    )
    return g


def opening_layer():
    """门洞内部：中洞透出暖光，两侧门洞是暗的凹进。

    上沿必须比白石横梁暗，否则小尺寸下三个门洞会跟门楼糊成一片白墙。
    中洞只做竖向渐变 + 一团柔光，不画路面透视线——48dp 下那些线只会变成噪点。
    """
    g = Image.new('RGBA', (W, W), (0, 0, 0, 0))
    d = ImageDraw.Draw(g, 'RGBA')
    y_top, y_bot = px(BEAM_B), px(BASE_Y)
    h = y_bot - y_top

    # 中洞：上沿偏暖褐（梁底的阴影），往下迅速转成米白
    l, r = px(OPEN_BIG[0]), px(OPEN_BIG[1])
    stops = [
        (0.00, (78, 58, 38)),
        (0.14, (150, 118, 82)),
        (0.34, (226, 200, 166)),
        (0.55, (252, 240, 218)),
        (0.80, (246, 230, 202)),
        (1.00, (228, 208, 176)),
    ]
    steps = 160
    for i in range(steps):
        t = i / (steps - 1)
        c = stops[-1][1]
        for k in range(len(stops) - 1):
            t0, c0 = stops[k]
            t1, c1 = stops[k + 1]
            if t0 <= t <= t1:
                c = lerp(c0, c1, (t - t0) / max(1e-6, t1 - t0))
                break
        yy = y_top + h * t
        d.rectangle([l, yy, r, yy + h / steps + 2], fill=c + (255,))

    # 两侧门洞：暗凹进，底部略微反光
    for idx in (0, 2):
        a, b = OPENINGS[idx]
        l2, r2 = px(a), px(b)
        steps = 120
        for i in range(steps):
            t = i / (steps - 1)
            c = lerp((10, 22, 38), (58, 64, 66), t ** 0.7)
            yy = y_top + h * t
            d.rectangle([l2, yy, r2, yy + h / steps + 2], fill=c + (255,))

    # 中洞尽头的柔光
    cx = (px(OPEN_BIG[0]) + px(OPEN_BIG[1])) / 2
    g.alpha_composite(radial_glow(cx, y_top + h * 0.30, 0.185 * W, WARM_HOT, 110))

    # 门洞上沿压暗，做出梁底的厚度
    # 注意：ImageDraw 在 RGBA 图上不会做 alpha 混合，只会替换像素。
    # 直接在这里画半透明色会把不透明的暖光渐变"打穿"，露出底下的蓝色背景，
    # 看起来就是门洞顶上横着一条蓝带。所以先画到独立图层再 alpha_composite。
    shade = Image.new('RGBA', (W, W), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shade)
    for (a, b) in OPENINGS:
        hh = 0.030 * W
        for i in range(44):
            t = i / 43
            sd.rectangle(
                [px(a), y_top + hh * t, px(b), y_top + hh * (t + 1 / 43)],
                fill=(32, 20, 10, int(165 * (1 - t) ** 1.4)),
            )
    g.alpha_composite(shade)

    # 门洞落在地面上的一摊暖光
    for idx, (a, b) in enumerate(OPENINGS):
        l, r = px(a), px(b)
        w = r - l
        pool = Image.new('RGBA', (W, W), (0, 0, 0, 0))
        pd = ImageDraw.Draw(pool)
        pd.ellipse(
            [l - w * 0.35, y_bot - 0.006 * W, r + w * 0.35, y_bot + 0.030 * W],
            fill=WARM_LIT + (90 if idx == 1 else 55,),
        )
        pool = pool.filter(ImageFilter.GaussianBlur(W * 0.004))
        g.alpha_composite(pool)

    return g


def gate_layer():
    g = Image.new('RGBA', (W, W), (0, 0, 0, 0))
    d = ImageDraw.Draw(g, 'RGBA')
    ov = px(CAP_OVER)
    ol, orr = px(OUT_L), px(OUT_R)

    # ---- 檐板：薄，两侧出挑 ----
    d.rectangle([ol - ov, px(CAP_T), orr + ov, px(CAP_B)], fill=STONE_HI)
    d.rectangle([ol - ov, px(CAP_T), orr + ov, px(CAP_T) + 0.004 * W], fill=(255, 255, 255))
    d.rectangle([ol - ov, px(CAP_B) - 0.011 * W, orr + ov, px(CAP_B)], fill=STONE_MID)
    d.rectangle([ol - ov, px(CAP_B) - 0.003 * W, orr + ov, px(CAP_B)], fill=STONE_DARK)
    d.rectangle([ol - ov, px(CAP_B) - 0.0012 * W, orr + ov, px(CAP_B)], fill=STONE_DEEP)

    # ---- 通长横梁 ----
    d.rectangle([ol, px(BEAM_T), orr, px(BEAM_B)], fill=STONE)
    d.rectangle([ol, px(BEAM_T), orr, px(BEAM_T) + 0.012 * W], fill=STONE_MID)
    d.rectangle([ol, px(BEAM_T), orr, px(BEAM_T) + 0.004 * W], fill=STONE_DARK)
    d.rectangle([ol, px(BEAM_B) - 0.012 * W, orr, px(BEAM_B)], fill=STONE_DARK)
    d.rectangle([ol, px(BEAM_B) - 0.0022 * W, orr, px(BEAM_B)], fill=STONE_DEEP)

    # 柱位处的石材分缝
    for (a, b) in PIERS:
        for xx in (a, b):
            d.rectangle([px(xx) - 0.0016 * W, px(BEAM_T), px(xx) + 0.0016 * W, px(BEAM_B)], fill=SEAM)

    # ---- 中央石匾 ----
    pl, pr = px(PLAQUE_L), px(PLAQUE_R)
    pt, pb = px(PLAQUE_T), px(PLAQUE_B)
    d.rectangle([pl, pt, pr, pb], fill=STONE_MID)
    d.rectangle([pl, pt, pr, pt + 0.0032 * W], fill=STONE_DEEP)
    d.rectangle([pl, pt, pl + 0.0032 * W, pb], fill=STONE_DARK)
    d.rectangle([pl, pb - 0.0032 * W, pr, pb], fill=STONE_HI)
    d.rectangle([pr - 0.0032 * W, pt, pr, pb], fill=STONE_HI)

    # 「同济大学」四字：楷体，按匾宽算字号，一次到位
    try:
        from PIL import ImageFont

        plate_w, plate_h = pr - pl, pb - pt
        fpath = None
        for cand in (
            'C:/Windows/Fonts/STKAITI.TTF',
            'C:/Windows/Fonts/simsun.ttc',
            'C:/Windows/Fonts/msyhbd.ttc',
        ):
            try:
                ImageFont.truetype(cand, 10)
                fpath = cand
                break
            except Exception:
                continue
        if fpath:
            text = '同济大学'
            fsize = int(min(plate_h * 0.82, plate_w * 0.92 / 4.24))
            font = ImageFont.truetype(fpath, fsize)
            gap = fsize * 0.070
            tw = sum(font.getlength(ch) for ch in text) + gap * 3
            xx = pl + (plate_w - tw) / 2
            for ch in text:
                d.text((xx + fsize * 0.014, pt + plate_h * 0.52 + fsize * 0.014),
                       ch, font=font, fill=STONE_HI, anchor='lm')
                d.text((xx, pt + plate_h * 0.52), ch, font=font, fill=ENGRAVE, anchor='lm')
                xx += font.getlength(ch) + gap
    except Exception as exc:
        print('font fallback:', exc)
        for i in range(4):
            xx = pl + (pr - pl) * (0.170 + i * 0.220)
            d.rounded_rectangle(
                [xx - 0.0072 * W, pt + (pb - pt) * 0.13, xx + 0.0072 * W, pb - (pb - pt) * 0.13],
                radius=0.0060 * W,
                fill=ENGRAVE,
            )

    # ---- 两侧浮雕花板 ----
    for (a, b) in (OPEN_SM_1, OPEN_SM_2):
        l2, r2 = px(a) + 0.009 * W, px(b) - 0.009 * W
        if r2 - l2 < 0.010 * W:
            continue
        t2 = px(BEAM_T) + (px(BEAM_B) - px(BEAM_T)) * 0.19
        b2 = px(BEAM_T) + (px(BEAM_B) - px(BEAM_T)) * 0.81
        d.rectangle([l2, t2, r2, b2], fill=STONE_MID)
        d.rectangle([l2, t2, r2, t2 + 0.0024 * W], fill=STONE_DEEP)
        d.rectangle([l2, t2, l2 + 0.0024 * W, b2], fill=STONE_DARK)
        d.rectangle([l2, b2 - 0.0024 * W, r2, b2], fill=STONE_HI)
        d.rectangle([r2 - 0.0024 * W, t2, r2, b2], fill=STONE_HI)
        # 花板上的浅浮雕：上下两道花叶起伏
        mid = (t2 + b2) / 2
        hh = (b2 - t2) * 0.26
        for s in (-1, 1):
            d.ellipse(
                [l2 + (r2 - l2) * 0.14, mid + s * hh - hh * 0.46,
                 l2 + (r2 - l2) * 0.86, mid + s * hh + hh * 0.46],
                fill=STONE_DARK,
            )
            d.ellipse(
                [l2 + (r2 - l2) * 0.19, mid + s * hh - hh * 0.30,
                 l2 + (r2 - l2) * 0.81, mid + s * hh + hh * 0.30],
                fill=STONE_MID,
            )
        d.rectangle([l2, mid - 0.0016 * W, r2, mid + 0.0016 * W], fill=STONE_DEEP)

    # ---- 四根粗方柱 ----
    for (a, b) in PIERS:
        l, r = px(a), px(b)
        w = r - l
        d.rectangle([l, px(BEAM_B), r, px(BASE_Y)], fill=STONE)
        d.rectangle([l, px(BEAM_B), l + w * 0.16, px(BASE_Y)], fill=STONE_HI)
        d.rectangle([r - w * 0.24, px(BEAM_B), r, px(BASE_Y)], fill=STONE_DARK)
        d.rectangle([r - w * 0.05, px(BEAM_B), r, px(BASE_Y)], fill=STONE_DEEP)
        d.rectangle([l, px(BEAM_B), r, px(BEAM_B) + 0.010 * W], fill=STONE_MID)
        d.rectangle([l, px(BEAM_B), r, px(BEAM_B) + 0.0035 * W], fill=STONE_DARK)
        # 柱身横缝
        for k in (0.30, 0.56, 0.78):
            yy = px(BEAM_B) + (px(BASE_Y) - px(BEAM_B)) * k
            d.rectangle([l + w * 0.04, yy, r - w * 0.06, yy + 0.0018 * W], fill=SEAM)
        # 柱础：外扩，压深
        bl, br = l - 0.013 * W, r + 0.013 * W
        bt = px(BASE_Y) - 0.055 * W
        d.rectangle([bl, bt, br, px(BASE_Y)], fill=STONE_MID)
        d.rectangle([bl, bt, bl + (br - bl) * 0.16, px(BASE_Y)], fill=STONE_HI)
        d.rectangle([br - (br - bl) * 0.24, bt, br, px(BASE_Y)], fill=STONE_DARK)
        d.rectangle([bl, bt, br, bt + 0.004 * W], fill=STONE_HI)
        d.rectangle([bl, px(BASE_Y) - 0.009 * W, br, px(BASE_Y)], fill=STONE_DARK)
        d.rectangle([bl, px(BASE_Y) - 0.0018 * W, br, px(BASE_Y)], fill=STONE_DEEP)
        d.rectangle([l, bt - 0.0022 * W, r, bt], fill=STONE_DEEP)

    # ---- 门洞上沿石楣 ----
    for (a, b) in OPENINGS:
        d.rectangle([px(a), px(BEAM_B), px(b), px(BEAM_B) + 0.008 * W], fill=STONE_DEEP)

    return g


def scene(with_bg):
    """完整画面：背景（可选）+ 地面 + 门洞 + 倒影 + 薄影 + 门楼 + 暗角。"""
    img = Image.new('RGBA', (W, W), (0, 0, 0, 0))
    if with_bg:
        img.alpha_composite(bg_layer())
        img.alpha_composite(ground_layer())

    img.alpha_composite(opening_layer())
    gate = gate_layer()

    if with_bg:
        # 地面倒影：取柱础那一小段，镜像后渐隐
        strip_h = int(0.075 * W)
        y0 = int(px(BASE_Y)) - strip_h
        strip = gate.crop((0, y0, W, int(px(BASE_Y))))
        strip = strip.transpose(Image.FLIP_TOP_BOTTOM)
        fade = Image.new('L', strip.size, 0)
        fd = ImageDraw.Draw(fade)
        for i in range(strip_h):
            fd.rectangle([0, i, W, i + 1], fill=int(52 * (1 - i / strip_h) ** 1.4))
        strip.putalpha(
            Image.composite(strip.getchannel('A'), Image.new('L', strip.size, 0), fade)
        )
        strip = strip.filter(ImageFilter.GaussianBlur(W * 0.0014))
        img.alpha_composite(strip, (0, int(px(BASE_Y))))

        # 柱础下的薄影
        sh = Image.new('RGBA', (W, W), (0, 0, 0, 0))
        sd = ImageDraw.Draw(sh)
        for (a, b) in PIERS:
            sd.ellipse(
                [px(a) - 0.022 * W, px(BASE_Y) - 0.004 * W,
                 px(b) + 0.022 * W, px(BASE_Y) + 0.017 * W],
                fill=(4, 26, 56, 130),
            )
        sh = sh.filter(ImageFilter.GaussianBlur(W * 0.005))
        img.alpha_composite(sh)

    img.alpha_composite(gate)

    if with_bg:
        # 四角压暗
        small = 220
        vig = Image.new('L', (small, small), 0)
        vd = ImageDraw.Draw(vig)
        for i in range(70):
            t = i / 69
            inset = t * small * 0.32
            vd.rectangle(
                [inset, inset, small - inset, small - inset],
                outline=int(96 * (1 - t) ** 2),
                width=2,
            )
        vig = vig.filter(ImageFilter.GaussianBlur(small * 0.09)).resize((W, W), Image.BILINEAR)
        dark = Image.new('RGBA', (W, W), (4, 24, 50, 255))
        dark.putalpha(vig)
        img.alpha_composite(dark)

    return img


def fit_circle(img, radius_frac, canvas=S):
    """等比缩放，使内容外框的对角线恰好落进半径 radius_frac*canvas 的圆。"""
    content = img.crop(img.getbbox())
    cw, ch = content.size
    k = (2 * radius_frac * canvas) / math.hypot(cw, ch)
    nw, nh = max(1, int(round(cw * k))), max(1, int(round(ch * k)))
    small = content.resize((nw, nh), Image.LANCZOS)
    out = Image.new('RGBA', (canvas, canvas), (0, 0, 0, 0))
    out.paste(small, ((canvas - nw) // 2, (canvas - nh) // 2), small)
    return out


def fit_box(img, frac, canvas=S):
    """等比缩放，使内容外框的长边等于 frac*canvas。"""
    content = img.crop(img.getbbox())
    cw, ch = content.size
    k = (frac * canvas) / max(cw, ch)
    nw, nh = max(1, int(round(cw * k))), max(1, int(round(ch * k)))
    small = content.resize((nw, nh), Image.LANCZOS)
    out = Image.new('RGBA', (canvas, canvas), (0, 0, 0, 0))
    out.paste(small, ((canvas - nw) // 2, (canvas - nh) // 2), small)
    return out


def circle_mask(canvas, radius_frac=0.5):
    ss = 4
    m = Image.new('L', (canvas * ss, canvas * ss), 0)
    r = canvas * ss * radius_frac
    c = canvas * ss / 2
    ImageDraw.Draw(m).ellipse([c - r, c - r, c + r, c + r], fill=255)
    return m.resize((canvas, canvas), Image.LANCZOS)


# ---------- 输出 ----------
full = scene(True).convert('RGB').resize((S, S), Image.LANCZOS)
full.save('shots/icon-master.png')
print('master', full.size)

# 圆形版：门楼整体缩到圆内，再铺一层蓝底
gate_only = scene(False)
round_gate = fit_circle(gate_only, 0.455)
round_bg = bg_layer().resize((S, S), Image.LANCZOS)
round_bg.alpha_composite(round_gate)
round_bg.putalpha(circle_mask(S, 0.5))
round_bg.save('shots/icon-round.png')
print('round', round_bg.size)

# 自适应图标前景：对角线落在 72/108 的安全圆里，圆/方/圆角方遮罩都不裁门
fg = fit_circle(gate_only, 0.3333)
fg.save('shots/icon-foreground.png')
print('foreground', fg.size, 'bbox', fg.getbbox())

# 小尺寸预览
for n in (48, 72, 96):
    full.resize((n, n), Image.LANCZOS).save(f'shots/icon-preview-{n}.png')

# 自适应遮罩模拟（圆 + 圆角方）
canvas = Image.new('RGBA', (S, S), BLUE + (255,))
canvas.alpha_composite(fg)
sim = canvas.copy()
sim.putalpha(circle_mask(S, 0.3333))
sim.resize((192, 192), Image.LANCZOS).save('shots/icon-adaptive-preview.png')
sq = canvas.copy()
m2 = Image.new('L', (S * 4, S * 4), 0)
ImageDraw.Draw(m2).rounded_rectangle([0, 0, S * 4 - 1, S * 4 - 1], radius=S * 4 * 0.18, fill=255)
sq.putalpha(m2.resize((S, S), Image.LANCZOS))
sq.resize((192, 192), Image.LANCZOS).save('shots/icon-squircle-preview.png')
print('previews done')
