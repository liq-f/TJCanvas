# -*- coding: utf-8 -*-
"""列出教务处 bundle 里的学生端路由 / 菜单 / 接口，输出 UTF-8 文件。"""
import re
import sys

src = sys.argv[1] if len(sys.argv) > 1 else 'tj_app.js'
out = sys.argv[2] if len(sys.argv) > 2 else 'scan-routes.txt'
d = open(src, encoding='utf-8', errors='ignore').read()
L = []


def w(s=''):
    L.append(s)


# 1) 所有路由 path
w('==== router paths (含 sign/attend/kaoqin/kecheng) ====')
paths = sorted(set(re.findall(r'path:"(/[a-zA-Z0-9_/\-]{2,60})"', d)))
for p in paths:
    if re.search(r'sign|attend|kq|check|lecture|grade|score|course|timetab', p, re.I):
        w('  ' + p)

w('')
w('==== 所有 api url 含 lectureservice / studentGrade ====')
for p in sorted(set(re.findall(r'url:"(/?api/[^"]+)"', d))):
    if re.search(r'lectureservice|studentGrade|scoremanage|election', p):
        w('  ' + p)

w('')
w('==== 学生端菜单项（含 我的/学生 的中文 label） ====')
for m in re.finditer(r'\{[^{}]{0,80}?name:"([^"]{2,20})"[^{}]{0,80}?path:"([^"]{2,60})"', d):
    if re.search(r'我的|学生|成绩|课表|签到|考勤', m.group(1)):
        w('  %s -> %s' % (m.group(1), m.group(2)))

w('')
w('==== signIn 字段出现处（去重前后 60 字符） ====')
seen = set()
for m in re.finditer(r'signIn[A-Za-z]*', d):
    k = m.group(0)
    if k not in seen:
        seen.add(k)
        w('  ' + k)

open(out, 'w', encoding='utf-8').write('\n'.join(L))
print('wrote', out, len(L))
