# -*- coding: utf-8 -*-
"""在教务处前端 bundle 里找「签到」相关接口、字段与页面标题。

bundle 是 UTF-8；Windows 控制台会乱码，所以结果一律写入 UTF-8 文件。
用法：python scripts/scan-jw-attendance.py <bundle.js> <out.txt>
"""
import re
import sys

src = sys.argv[1] if len(sys.argv) > 1 else 'tj_app.js'
out = sys.argv[2] if len(sys.argv) > 2 else 'scan-out.txt'

d = open(src, encoding='utf-8', errors='ignore').read()
lines = []


def w(s=''):
    lines.append(s)


w('# bundle: %s  chars=%d' % (src, len(d)))
w('')

KEYWORDS = ['签到', '考勤', '出勤', '点名', '缺勤', '请假']
for kw in KEYWORDS:
    ms = list(re.finditer(kw, d))
    w('=' * 12 + ' %s  (%d)' % (kw, len(ms)))
    for m in ms[:6]:
        seg = d[max(0, m.start() - 200): m.start() + 140].replace('\n', ' ')
        w('  ...' + seg + '...')
        w('')
    w('')

# 所有 api url
w('=' * 12 + ' all api urls mentioning sign/check/attend/roll')
for p in sorted(set(re.findall(r'url:"(api/[^"]+)"', d))):
    if re.search(r'sign|Sign|check|Check|attend|Attend|roll', p):
        w('  ' + p)
w('')

# 所有 opmodule/oppage 里带签到的
w('=' * 12 + ' opmodule/oppage with 签到')
for m in re.finditer(r'opmodule:"([^"]{0,20})",oppage:"([^"]{0,40})",optype:"([^"]{0,30})"', d):
    if '签到' in m.group(2) or '签到' in m.group(3):
        w('  %s | %s | %s' % m.groups())
w('')

open(out, 'w', encoding='utf-8').write('\n'.join(lines))
print('wrote', out, len(lines), 'lines')
