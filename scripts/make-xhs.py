"""生成小红书卡片（3:4，1080x1440）。

版式：文字区在上，手机截图在下并出血，和 App 本身的浅灰蓝底、同济蓝
强调色保持一致。
"""
from PIL import Image, ImageDraw, ImageFont
import os

W, H = 1080, 1440
BG = (245, 247, 250)
INK = (22, 28, 38)
INK2 = (86, 98, 114)
INK3 = (146, 158, 174)
BLUE = (11, 90, 168)
DEEP_1 = (22, 38, 62)
DEEP_2 = (38, 54, 86)
WHITE = (255, 255, 255)

BOLD = 'C:/Windows/Fonts/msyhbd.ttc'
REG = 'C:/Windows/Fonts/msyh.ttc'


def f(size, bold=True):
    return ImageFont.truetype(BOLD if bold else REG, size)


def wrap(d, xy, s, font, fill, width, lh):
    lines, cur = [], ''
    for ch in s:
        if ch == '\n':
            lines.append(cur)
            cur = ''
            continue
        if d.textlength(cur + ch, font=font) > width:
            lines.append(cur)
            cur = ch
        else:
            cur += ch
    lines.append(cur)
    x, y = xy
    for ln in lines:
        d.text((x, y), ln, font=font, fill=fill)
        y += lh
    return y


def base():
    im = Image.new('RGB', (W, H), BG)
    return im, ImageDraw.Draw(im)


def rounded(im, radius):
    m = Image.new('L', im.size, 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, im.width - 1, im.height - 1], radius=radius, fill=255)
    out = im.convert('RGBA')
    out.putalpha(m)
    return out


def phone(path, w, crop=None):
    """截图放进白色圆角卡，带描边。crop=(y0,y1) 可只取纵向一段。"""
    im = Image.open(path).convert('RGB')
    if crop:
        im = im.crop((0, crop[0], im.width, crop[1]))
    h = int(im.height * w / im.width)
    im = im.resize((w, h), Image.LANCZOS)
    card = rounded(im, 44)
    pad = 9
    holder = Image.new('RGBA', (w + pad * 2, h + pad * 2), (0, 0, 0, 0))
    bgc = Image.new('RGBA', holder.size, (0, 0, 0, 0))
    ImageDraw.Draw(bgc).rounded_rectangle([0, 0, holder.width - 1, holder.height - 1],
                                          radius=52, fill=WHITE + (255,))
    holder.alpha_composite(bgc)
    holder.alpha_composite(card, (pad, pad))
    return holder


def vertical_grad(size, c1, c2):
    g = Image.new('RGB', (1, size[1]))
    d = ImageDraw.Draw(g)
    for y in range(size[1]):
        t = y / (size[1] - 1)
        d.point((0, y), tuple(int(c1[i] + (c2[i] - c1[i]) * t) for i in range(3)))
    return g.resize(size, Image.BILINEAR)


def wordmark(d, xy, color=INK3):
    d.text(xy, '济课', font=f(30), fill=color)


# ---------------------------------------------------------------- 封面
def cover():
    im, d = base()
    im.paste(vertical_grad((W, 760), DEEP_1, DEEP_2), (0, 0))
    d = ImageDraw.Draw(im)

    d.text((84, 92), '同济大学 · Canvas 客户端', font=f(32, False), fill=(142, 168, 200))
    d.text((80, 156), '济课', font=f(158), fill=WHITE)
    d.text((404, 250), 'Jìkè', font=f(48, False), fill=(132, 162, 198))

    wrap(d, (86, 366), '今天上什么课、作业几时交，\n打开济课就能看。', f(50), (228, 238, 250), 760, 72)

    tags = ['DDL 倒计时', '课表', '录课回看']
    x = 86
    for t in tags:
        tw = d.textlength(t, font=f(29, False))
        d.rounded_rectangle([x, 566, x + tw + 42, 622], radius=28, fill=(255, 255, 255, 30))
        d.text((x + 21, 580), t, font=f(29, False), fill=(186, 208, 234))
        x += tw + 60

    for path, x, dy in [('shots/xhs-raw/timetable.png', 34, 26),
                        ('shots/xhs-raw/home.png', 300, 0),
                        ('shots/xhs-raw/grades.png', 566, 26)]:
        p = phone(path, 660)
        im.paste(p, (x, 700 + dy), p)

    im.save('shots/xhs/00-封面.png')
    print('00-封面')


# ---------------------------------------------------------------- 功能页
def feature(out, kicker, title, body, shot, crop=None, pw=660):
    im, d = base()
    d.rectangle([0, 0, 10, H], fill=BLUE)

    d.text((84, 92), kicker, font=f(31, False), fill=BLUE)
    y = wrap(d, (84, 146), title, f(68), INK, 900, 92)
    wrap(d, (84, y + 24), body, f(34, False), INK2, 880, 54)
    wordmark(d, (W - 84 - 64, 96))

    p = phone(shot, pw, crop)
    x = (W - p.width) // 2
    im.paste(p, (x, 470), p)
    im.save(f'shots/xhs/{out}.png')
    print(out)


# ---------------------------------------------------------------- 收尾
def ending():
    im, d = base()
    im.paste(vertical_grad((W, H), DEEP_1, DEEP_2), (0, 0))
    d = ImageDraw.Draw(im)

    d.text((84, 150), '怎么装', font=f(72), fill=WHITE)
    d.text((86, 258), 'Android，22.9 MB，不需要 Root', font=f(34, False), fill=(150, 176, 208))

    steps = [
        ('1', '打开 GitHub', 'github.com/liq-f/TJCanvas'),
        ('2', '下载 Jike.apk', 'Releases 页面里的最新构建'),
        ('3', '允许安装未知来源', '系统会弹一次，点允许即可'),
        ('4', '用学号密码登录', '密码只加密存在本机，不上传'),
    ]
    y = 372
    for n, t, s in steps:
        d.ellipse([84, y, 84 + 62, y + 62], fill=(255, 255, 255, 34))
        d.text((84 + 31, y + 12), n, font=f(32), fill=(180, 205, 235))
        d.text((176, y + 2), t, font=f(40), fill=WHITE)
        d.text((176, y + 56), s, font=f(30, False), fill=(138, 164, 198))
        y += 142

    # 二维码：扫码直接进 Releases，省得在手机上敲地址
    qr_size = 236
    qr_x, qr_y = W - 84 - qr_size, 968
    qr = Image.open('shots/xhs-qr.png').convert('RGBA')
    qr = qr.resize((qr_size, qr_size), Image.LANCZOS)
    plate = Image.new('RGBA', (qr_size + 44, qr_size + 44), (0, 0, 0, 0))
    ImageDraw.Draw(plate).rounded_rectangle([0, 0, plate.width - 1, plate.height - 1],
                                            radius=28, fill=(250, 252, 255, 255))
    plate.alpha_composite(qr, (22, 22))
    im.paste(plate, (qr_x - 22, qr_y - 22), plate)
    d.text((qr_x - 22, qr_y + qr_size + 26), '扫码直接下载', font=f(26, False),
           fill=(138, 164, 198))

    d.line([84, 1000, qr_x - 70, 1000], fill=(255, 255, 255, 40), width=2)
    wrap(d, (84, 1040), '非官方客户端，个人学习用途。\n数据和密码都留在你自己的手机上。\n\n'
                        '之后打开 App 会顺手检查更新，\n有新版本时点「立即更新」就好。',
         f(31, False), (128, 154, 188), qr_x - 84 - 60, 50)

    im.save('shots/xhs/06-怎么装.png')
    print('06-怎么装')


if __name__ == '__main__':
    os.makedirs('shots/xhs', exist_ok=True)
    cover()
    feature('01-DDL', '作业',
            '快到期的作业，打开先看见',
            '最近要交的作业会放在最上面，\n'
            '还剩多久一眼就能看到。往下翻，\n'
            '未来两周的待办也都排好了。',
            'shots/xhs-raw/home.png')
    feature('02-课表', '课表',
            '这周上什么课，打开就知道',
            '整学期课表直接排好，一周七天。\n'
            '每门课有自己的颜色，上课地点也在格子里，\n'
            '左右切换就能看别的周。',
            'shots/xhs-raw/timetable.png')
    feature('03-成绩', '成绩',
            '想算绩点，不用再开表格',
            '成绩可以从教务处导入，也可以拍照识别。\n'
            '加权 GPA 按同济 5.0 制来算，\n'
            '还能看看本学期成绩对累计绩点的影响。',
            'shots/xhs-raw/grades.png')
    feature('04-课程', '课程',
            '这门课的事，都放在一起了',
            '点进课程，作业、成绩、签到、通知、文件和录课回看\n'
            '都能在这里找到。作业按日期排好，\n'
            '每项还会显示截止倒计时。',
            'shots/xhs-raw/detail.png')
    feature('05-通知', '通知',
            '教务处通知，也能在这里看',
            '除了 Canvas 课程通知，教务处「1 系统」的公告\n'
            '也会按时间排好。点开看正文，\n'
            '需要时还能直接跳回教务处。',
            'shots/xhs-raw/announce.png')
    ending()
