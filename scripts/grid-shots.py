"""给截图叠加 10% 网格 + 百分比标注，用于确定标注框坐标。"""
from PIL import Image, ImageDraw, ImageFont
import glob, os

SRC = "local-tests/jike-cards/raw"
OUT = "local-tests/jike-cards/raw/grid"
os.makedirs(OUT, exist_ok=True)

FONT = "C:/Windows/Fonts/arialbd.ttf"
f = ImageFont.truetype(FONT, 34)

files = ["02-home.png", "11-timetable.png", "03-courses.png", "14-course-tabs.png",
         "13-grades.png", "12-announce.png", "07-replay.png", "09-palette.png"]

for name in files:
    im = Image.open(os.path.join(SRC, name)).convert("RGB")
    W, H = im.size
    d = ImageDraw.Draw(im)
    for i in range(1, 10):
        x = W * i / 10
        d.line([(x, 0), (x, H)], fill=(255, 0, 128), width=2)
        d.text((x + 6, 8), str(i * 10), font=f, fill=(255, 0, 128))
        d.text((x + 6, H - 50), str(i * 10), font=f, fill=(255, 0, 128))
    for j in range(1, 10):
        y = H * j / 10
        d.line([(0, y), (W, y)], fill=(0, 160, 255), width=2)
        d.text((6, y + 2), str(j * 10), font=f, fill=(0, 120, 255))
        d.text((W - 70, y + 2), str(j * 10), font=f, fill=(0, 120, 255))
    im.save(os.path.join(OUT, name))
    print("grid", name)
