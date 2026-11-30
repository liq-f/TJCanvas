import io, re, sys

src = io.open(sys.argv[1], encoding='utf-8', errors='replace').read()
out = io.open(sys.argv[2], 'w', encoding='utf-8')

# 所有形如 "xxx/yyy" 的路径字符串
paths = set(re.findall(r'["\']((?:/|https?://)[A-Za-z0-9_\-./{}$:?=&%]{3,120})["\']', src))
out.write('== PATHS ==\n')
for p in sorted(paths):
    out.write(p + '\n')

# axios baseURL / api 拼接
out.write('\n== baseURL / request ==\n')
for m in re.finditer(r'(baseURL|VUE_APP[A-Z_]*|process\.env\.[A-Z_]+)\s*[:=]\s*["\']([^"\']{0,120})["\']', src):
    out.write(m.group(0) + '\n')

# 含关键字的片段
out.write('\n== KEYWORD CONTEXT ==\n')
for kw in ['sign', 'record', 'rollcall', 'attendance', 'student', 'course', 'list']:
    out.write('\n--- %s ---\n' % kw)
    for m in list(re.finditer(kw, src, re.I))[:40]:
        s = max(0, m.start() - 90)
        seg = src[s:m.start() + 130].replace('\n', ' ')
        out.write(seg + '\n')
out.close()
print('done', len(paths))
