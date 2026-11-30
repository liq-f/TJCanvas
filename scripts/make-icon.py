"""生成 TJCanvas 应用图标：同济校门（四平路正门）。

照参考图的实测比例（把 789×291 的参考图归一化后量一遍）：
  · 门楼横跨 x = 0.105 → 0.895，檐板顶 y = 0.300，地面 y = 0.845
  · 檐板很薄（0.300 → 0.352），两侧各出挑 0.016
  · 横梁 0.352 → 0.545，中央是「同济大学」石匾，两侧各一块浮雕花板
  · 四根粗方柱：外侧两根最宽（0.088），中间两根略窄（0.072）
  · 三个门洞：中央 0.250，两侧 0.070
  · 门楼背后是整片明亮的绿荫，树冠高出檐板，顶部留一条天空
  · 门前两侧绿篱，中间让出通往校门的路；地面是浅色铺装
  · 中央门洞里是林荫道，尽头透亮，两个人正往里走

风格：明亮插画，绿有层次（暗部→中间调→受光的高光叶团），不用描边。
用 PIL 直接画，4 倍超采样后 LANCZOS 缩小（没有可用的图片生成服务）。
"""
from PIL import Image, ImageDraw, ImageFilter
import random

S = 1024
SS = 4
W = S * SS

# ---------- 调色 ----------
SKY_TOP = (58, 138, 206)
SKY_BOT = (24, 88, 152)

STONE = (250, 251, 253)
STONE_LT = (255, 255, 255)
STONE_MID = (233, 239, 246)
STONE_DARK = (198, 209, 224)
STONE_DEEP = (160, 176, 199)
SEAM = (216, 225, 237)

G_DEEP = (32, 74, 52)      # 最暗的树影
G_DARK = (52, 104, 68)
G_MID = (80, 140, 86)
G_LIT = (118, 176, 104)
G_HI = (160, 206, 126)
G_TOP = (196, 226, 148)    # 受光最亮的叶尖

PAVE = (238, 242, 248)
PAVE_2 = (222, 230, 241)
PAVE_3 = (203, 214, 229)

PATH = (238, 243, 249)
PATH_2 = (216, 226, 239)


def lerp(a, b, t):
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(3))


def vgrad(size, top, bot):
    img = Image.new('RGB', (1, size), top)
    d = ImageDraw.Draw(img)
    for y in range(size):
        d.point((0, y), lerp(top, bot, y / max(1, size - 1)))
    return img.resize((size, size), Image.BILINEAR)


# ---------- 几何（0~1 比例，画的时候乘 W） ----------
def px(v):
    return v * W


OUT_L, OUT_R = 0.138, 0.862
CAP_T, CAP_B = 0.322, 0.372
BEAM_T, BEAM_B = 0.372, 0.560
BASE_Y = 0.812

CAP_OVER = 0.017

# 四根柱：(左边, 宽)。外侧宽、内侧窄
COL_W_OUT = 0.088
COL_W_IN = 0.072
OPEN_S = 0.070
OPEN_M = 0.250

# 从左往右：外柱 侧洞 内柱 中洞 内柱 侧洞 外柱
_x = OUT_L
PIERS = []
OPENINGS = []
PIERS.append((_x, _x + COL_W_OUT)); _x += COL_W_OUT
OPENINGS.append((_x, _x + OPEN_S)); _x += OPEN_S
PIERS.append((_x, _x + COL_W_IN)); _x += COL_W_IN
OPENINGS.append((_x, _x + OPEN_M)); _x += OPEN_M
PIERS.append((_x, _x + COL_W_IN)); _x += COL_W_IN
OPENINGS.append((_x, _x + OPEN_S)); _x += OPEN_S
PIERS.append((_x, _x + COL_W_OUT)); _x += COL_W_OUT
# 对齐右端
_shift = OUT_R - _x
PIERS = [(a + _shift, b + _shift) for (a, b) in PIERS]
OPENINGS = [(a + _shift, b + _shift) for (a, b) in OPENINGS]
OPEN_SM_1, OPEN_BIG, OPEN_SM_2 = OPENINGS

# 转成像素
OUT_L, OUT_R = px(OUT_L), px(OUT_R)
CAP_T, CAP_B = px(CAP_T), px(CAP_B)
BEAM_T, BEAM_B = px(BEAM_T), px(BEAM_B)
BASE_Y = px(BASE_Y)
PIERS = [(px(a), px(b)) for (a, b) in PIERS]
OPENINGS = [(px(a), px(b)) for (a, b) in OPENINGS]
OPEN_SM_1, OPEN_BIG, OPEN_SM_2 = OPENINGS


def puff(d, cx, cy, r, c_lo, c_mid, c_hi, rnd):
    """一团树冠：暗底 + 中间调 + 偏上偏左的受光。"""
    d.ellipse([cx - r, cy - r * 0.96, cx + r, cy + r * 0.96], fill=c_lo)
    r2 = r * 0.80
    d.ellipse([cx - r2, cy - r2 * 0.92, cx + r2, cy + r2 * 0.92], fill=c_mid)
    r3 = r * 0.54
    d.ellipse(
        [cx - r3 * 1.02, cy - r3 * 1.28, cx + r3 * 0.72, cy + r3 * 0.30],
        fill=c_hi,
    )


def treeline(d):
    rnd = random.Random(20261130)

    # 先铺一整块绿底，否则树团之间的缝会漏出天空
    d.rectangle([-0.03 * W, 0.170 * W, 1.03 * W, BASE_Y], fill=G_DARK)

    # 一行行树冠：越往下越大越亮（近处受光）
    rows = [
        (0.180, 0.040, 0.086, G_DEEP, G_DARK, G_MID, 1.30),
        (0.236, 0.038, 0.082, G_DARK, G_MID, G_LIT, 1.34),
        (0.300, 0.036, 0.078, G_DARK, G_MID, G_LIT, 1.38),
        (0.368, 0.034, 0.074, G_MID, G_LIT, G_HI, 1.40),
        (0.444, 0.034, 0.070, G_MID, G_LIT, G_HI, 1.42),
        (0.526, 0.032, 0.066, G_MID, G_LIT, G_HI, 1.44),
        (0.612, 0.032, 0.062, G_LIT, G_HI, G_TOP, 1.46),
        (0.700, 0.030, 0.058, G_LIT, G_HI, G_TOP, 1.50),
        (0.786, 0.030, 0.054, G_HI, G_TOP, G_TOP, 1.54),
    ]
    for (cy0, rmin, rmax, lo, mid, hi, step) in rows:
        xx = -0.16 * W
        while xx < 1.16 * W:
            r = rnd.uniform(rmin, rmax) * W
            cy = px(cy0) + rnd.uniform(-0.012, 0.012) * W
            puff(d, xx, cy, r, lo, mid, hi, rnd)
            xx += r * step

    # 树荫：越靠近地面越暗（否则门洞透出来一片浅绿，读成白墙）
    shade = Image.new('RGBA', (W, W), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shade)
    y0, y1 = 0.470 * W, BASE_Y
    steps = 90
    for i in range(steps):
        t = i / (steps - 1)
        yy = y0 + (y1 - y0) * t
        a = int(150 * (t ** 1.5))
        sd.rectangle([0, yy, W, yy + (y1 - y0) / steps + 2], fill=(14, 44, 30, a))
    d.bitmap((0, 0), shade.split()[-1], fill=None) if False else None
    d._image.paste(  # type: ignore[attr-defined]
        Image.alpha_composite(d._image.crop((0, 0, W, W)), shade).crop((0, 0, W, W)),
        (0, 0),
    )

    # 少量更亮的高光叶团，打破均匀
    rnd2 = random.Random(7)
    for _ in range(70):
        cx = rnd2.uniform(-0.03, 1.03) * W
        cy = rnd2.uniform(0.20, 0.78) * W
        r = rnd2.uniform(0.008, 0.020) * W
        c = rnd2.choice([G_HI, G_TOP, G_HI])
        d.ellipse([cx - r, cy - r * 0.9, cx + r, cy + r * 0.9], fill=c)

    # ---- 中央门洞里的林荫道 ----
    l, r = OPEN_BIG
    cx = (l + r) / 2
    span = r - l
    y_top = BEAM_B

    # 门洞地面：整块浅色，底部铺满
    d.polygon(
        [
            (cx - span * 0.30, y_top),
            (cx + span * 0.30, y_top),
            (cx + span * 0.52, BASE_Y),
            (cx - span * 0.52, BASE_Y),
        ],
        fill=G_MID,
    )
    # 中间的路：上窄下宽
    d.polygon(
        [
            (cx - span * 0.135, y_top),
            (cx + span * 0.135, y_top),
            (cx + span * 0.300, BASE_Y),
            (cx - span * 0.300, BASE_Y),
        ],
        fill=PATH,
    )
    # 路两侧压一道更深的草
    for sign in (-1, 1):
        d.polygon(
            [
                (cx + sign * span * 0.135, y_top),
                (cx + sign * span * 0.300, y_top),
                (cx + sign * span * 0.430, BASE_Y),
                (cx + sign * span * 0.300, BASE_Y),
            ],
            fill=G_LIT,
        )
        d.polygon(
            [
                (cx + sign * span * 0.230, y_top),
                (cx + sign * span * 0.300, y_top),
                (cx + sign * span * 0.520, BASE_Y),
                (cx + sign * span * 0.430, BASE_Y),
            ],
            fill=G_DARK,
        )

    # 门洞上沿挂下来的树冠（近处的大，柔一点）
    for sign in (-1, 1):
        for k in range(3):
            t = k / 2.0
            ty = y_top - span * (0.02 + 0.03 * t)
            tx = cx + sign * span * (0.190 + 0.110 * t)
            rr = span * (0.150 + 0.060 * t)
            d.ellipse([tx - rr, ty - rr * 0.90, tx + rr, ty + rr * 0.90], fill=G_DARK)
            d.ellipse(
                [tx - rr * 0.72, ty - rr * 0.86, tx + rr * 0.72, ty + rr * 0.34],
                fill=G_MID,
            )


def gate(d):
    # ---- 檐板：薄薄一块，两侧出挑 ----
    ov = px(CAP_OVER)
    d.rectangle([OUT_L - ov, CAP_T, OUT_R + ov, CAP_B], fill=STONE_LT)
    d.rectangle([OUT_L - ov, CAP_T, OUT_R + ov, CAP_T + 0.006 * W], fill=(255, 255, 255))
    d.rectangle([OUT_L - ov, CAP_B - 0.008 * W, OUT_R + ov, CAP_B], fill=STONE_MID)
    d.rectangle([OUT_L - ov, CAP_B - 0.0015 * W, OUT_R + ov, CAP_B], fill=STONE_DEEP)
    # 檐板投在横梁上的阴影
    d.rectangle([OUT_L, CAP_B, OUT_R, CAP_B + 0.007 * W], fill=STONE_DARK)

    # ---- 横梁 ----
    d.rectangle([OUT_L, BEAM_T, OUT_R, BEAM_B], fill=STONE)
    d.rectangle([OUT_L, BEAM_B - 0.011 * W, OUT_R, BEAM_B], fill=STONE_DARK)
    d.rectangle([OUT_L, BEAM_B - 0.0018 * W, OUT_R, BEAM_B], fill=STONE_DEEP)

    # 柱位处的石材分缝
    for (a, b) in PIERS:
        for xx in (a, b):
            d.rectangle([xx - 0.0018 * W, BEAM_T, xx + 0.0018 * W, BEAM_B], fill=SEAM)

    # ---- 中央石匾 ----
    l, r = OPEN_BIG
    pl, pr = l + 0.016 * W, r - 0.016 * W
    pt = BEAM_T + (BEAM_B - BEAM_T) * 0.16
    pb = BEAM_T + (BEAM_B - BEAM_T) * 0.84
    d.rectangle([pl, pt, pr, pb], fill=STONE_MID)
    d.rectangle([pl, pt, pr, pt + 0.0035 * W], fill=STONE_DEEP)
    d.rectangle([pl, pb - 0.0035 * W, pr, pb], fill=STONE_DEEP)
    d.rectangle([pl, pt, pl + 0.0035 * W, pb], fill=STONE_DEEP)
    d.rectangle([pr - 0.0035 * W, pt, pr, pb], fill=STONE_DEEP)
    # 「同济大学」四个字（石匾常用楷体，用华文楷体）
    try:
        from PIL import ImageFont

        plate_w = pr - pl
        plate_h = pb - pt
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
            fsize = int(plate_h * 0.86)
            font = ImageFont.truetype(fpath, fsize)
            text = '同济大学'
            gap = plate_w * 0.020
            tw = sum(font.getlength(ch) for ch in text) + gap * 3
            # 字太宽就缩
            while tw > plate_w * 0.90 and fsize > 10:
                fsize -= 4
                font = ImageFont.truetype(fpath, fsize)
                tw = sum(font.getlength(ch) for ch in text) + gap * 3
            xx = pl + (plate_w - tw) / 2
            for ch in text:
                d.text((xx, pt + plate_h * 0.50), ch, font=font, fill=STONE_DEEP, anchor='lm')
                xx += font.getlength(ch) + gap
    except Exception as exc:  # 字体不可用时退回四道刻痕
        print('font fallback:', exc)
        for i in range(4):
            xx = pl + (pr - pl) * (0.170 + i * 0.220)
            d.rounded_rectangle(
                [xx - 0.0072 * W, pt + (pb - pt) * 0.13, xx + 0.0072 * W, pb - (pb - pt) * 0.13],
                radius=0.0060 * W,
                fill=STONE_DEEP,
            )

    # ---- 两侧浮雕花板 ----
    for (a, b) in (OPEN_SM_1, OPEN_SM_2):
        l2, r2 = a + 0.008 * W, b - 0.008 * W
        if r2 - l2 < 0.014 * W:
            continue
        t2 = BEAM_T + (BEAM_B - BEAM_T) * 0.22
        b2 = BEAM_T + (BEAM_B - BEAM_T) * 0.78
        d.rectangle([l2, t2, r2, b2], fill=STONE_MID)
        d.rectangle([l2, t2, r2, t2 + 0.0022 * W], fill=STONE_DEEP)
        d.rectangle([l2, b2 - 0.0022 * W, r2, b2], fill=STONE_DEEP)
        mid = (t2 + b2) / 2
        d.rectangle([l2, mid - 0.0022 * W, r2, mid + 0.0022 * W], fill=STONE_DEEP)

    # ---- 四根粗方柱 ----
    for (l, r) in PIERS:
        w = r - l
        d.rectangle([l, BEAM_B, r, BASE_Y], fill=STONE)
        # 上部轻微压暗，做出受光方向
        d.rectangle([l, BEAM_B, r, BEAM_B + (BASE_Y - BEAM_B) * 0.10], fill=STONE_MID)
        # 右侧暗面
        d.rectangle([r - w * 0.26, BEAM_B, r, BASE_Y], fill=STONE_DARK)
        # 左侧高光
        d.rectangle([l, BEAM_B, l + w * 0.12, BASE_Y], fill=STONE_LT)
        # 柱身横缝
        for k in (0.32, 0.60, 0.80):
            yy = BEAM_B + (BASE_Y - BEAM_B) * k
            d.rectangle([l + w * 0.03, yy, r - w * 0.04, yy + 0.0022 * W], fill=SEAM)
        # 柱础
        bl, br = l - 0.014 * W, r + 0.014 * W
        d.rectangle([bl, BASE_Y - 0.062 * W, br, BASE_Y], fill=STONE_MID)
        d.rectangle([bl, BASE_Y - 0.062 * W, br, BASE_Y - 0.050 * W], fill=STONE_LT)
        d.rectangle([bl, BASE_Y - 0.010 * W, br, BASE_Y], fill=STONE_DARK)
        d.rectangle([bl, BASE_Y - 0.0022 * W, br, BASE_Y], fill=STONE_DEEP)
        # 柱身与柱础之间的暗缝
        d.rectangle([l, BASE_Y - 0.064 * W, r, BASE_Y - 0.062 * W], fill=STONE_DEEP)

    # ---- 门洞上沿石楣 ----
    for (a, b) in OPENINGS:
        d.rectangle([a, BEAM_B, b, BEAM_B + 0.010 * W], fill=STONE_DEEP)


def hedge(d):
    """门前两侧绿篱，中间让出通往校门的路。"""
    top = 0.762 * W
    l, r = OPEN_BIG
    cx = (l + r) / 2
    gap = (r - l) * 0.46
    bot = BASE_Y + 0.008 * W

    def band(x0, x1):
        if x1 - x0 < 0.02 * W:
            return
        d.rounded_rectangle([x0, top, x1, bot], radius=0.010 * W, fill=G_MID)
        # 顶面受光
        d.rounded_rectangle(
            [x0, top + 0.006 * W, x1, top + 0.024 * W], radius=0.008 * W, fill=G_LIT
        )
        d.rounded_rectangle(
            [x0, top + 0.006 * W, x1, top + 0.014 * W], radius=0.006 * W, fill=G_HI
        )
        # 扇贝形的顶边
        rnd = random.Random(int(x0) & 0xFFFF)
        xx = x0 + 0.006 * W
        while xx < x1 - 0.004 * W:
            rr = rnd.uniform(0.010, 0.016) * W
            d.ellipse([xx - rr, top - rr * 0.62, xx + rr, top + rr * 0.62], fill=G_LIT)
            d.ellipse(
                [xx - rr * 0.66, top - rr * 0.78, xx + rr * 0.66, top + rr * 0.20],
                fill=G_HI,
            )
            xx += rr * 1.24
        # 底部阴影
        d.rectangle([x0, bot - 0.010 * W, x1, bot], fill=G_DEEP)

    band(-0.03 * W, cx - gap)
    band(cx + gap, 1.03 * W)


def ground(d):
    """门前铺装：浅色，带几道透视线。"""
    d.rectangle([0, BASE_Y, W, W], fill=PAVE)
    # 近处的横缝
    for k, alpha in ((0.845, 0), (0.885, 0), (0.935, 0)):
        yy = px(k)
        d.rectangle([0, yy, W, yy + 0.004 * W], fill=PAVE_2)
    # 中央的路面（从门洞往下展开）
    l, r = OPEN_BIG
    cx = (l + r) / 2
    span = r - l
    d.polygon(
        [
            (cx - span * 0.470, BASE_Y),
            (cx + span * 0.470, BASE_Y),
            (cx + span * 0.86, W),
            (cx - span * 0.86, W),
        ],
        fill=PATH,
    )
    for sign in (-1, 1):
        d.polygon(
            [
                (cx + sign * span * 0.470, BASE_Y),
                (cx + sign * span * 0.400, BASE_Y),
                (cx + sign * span * 0.70, W),
                (cx + sign * span * 0.86, W),
            ],
            fill=PATH_2,
        )


def draw_all(base, with_ground):
    d = ImageDraw.Draw(base, 'RGBA')

    green = Image.new('RGBA', (W, W), (0, 0, 0, 0))
    treeline(ImageDraw.Draw(green, 'RGBA'))
    green = green.filter(ImageFilter.GaussianBlur(W * 0.0016))
    base.alpha_composite(green)

    if with_ground:
        g = Image.new('RGBA', (W, W), (0, 0, 0, 0))
        ground(ImageDraw.Draw(g, 'RGBA'))
        base.alpha_composite(g)

    d = ImageDraw.Draw(base, 'RGBA')

    # 门楼在地面上的投影
    shadow = Image.new('RGBA', (W, W), (0, 0, 0, 0))
    shd = ImageDraw.Draw(shadow)
    shd.ellipse(
        [OUT_L - 0.03 * W, BASE_Y - 0.006 * W, OUT_R + 0.03 * W, BASE_Y + 0.026 * W],
        fill=(26, 52, 88, 90),
    )
    shadow = shadow.filter(ImageFilter.GaussianBlur(W * 0.007))
    base.alpha_composite(shadow)

    gate(ImageDraw.Draw(base, 'RGBA'))

    h = Image.new('RGBA', (W, W), (0, 0, 0, 0))
    hedge(ImageDraw.Draw(h, 'RGBA'))
    h = h.filter(ImageFilter.GaussianBlur(W * 0.0007))
    base.alpha_composite(h)

    # 顶部一点天光
    glow = Image.new('RGBA', (W, W), (0, 0, 0, 0))
    ImageDraw.Draw(glow).ellipse(
        [-W * 0.45, -W * 0.62, W * 1.45, W * 0.18], fill=(150, 210, 255, 20)
    )
    glow = glow.filter(ImageFilter.GaussianBlur(W * 0.08))
    base.alpha_composite(glow)


master = vgrad(W, SKY_TOP, SKY_BOT).convert('RGBA')
draw_all(master, True)
master = master.convert('RGB').resize((S, S), Image.LANCZOS)
master.save('shots/icon-master.png')
print('master', master.size)

fg = Image.new('RGBA', (W, W), (0, 0, 0, 0))
draw_all(fg, False)
fg_out = fg.resize((S, S), Image.LANCZOS)
fg_out.save('shots/icon-foreground.png')
print('foreground', fg_out.size, 'bbox', fg_out.getbbox())
