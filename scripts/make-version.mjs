/**
 * 生成 version.json —— App 靠它判断「有没有新版」。
 *
 * 版本号的唯一来源是 android/app/build.gradle，这里只负责把它连同
 * 更新说明一起写成 JSON。CI 每次构建都会重新生成并塞进 release 资产，
 * 所以发版只需要改 build.gradle 的 versionCode / versionName。
 *
 * 用法：
 *   node scripts/make-version.mjs                 # 写 version.json
 *   node scripts/make-version.mjs --notes "..."   # 带更新说明
 *   node scripts/make-version.mjs --print         # 只打印不写文件
 */
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const gradle = path.join(root, 'android/app/build.gradle');
const src = fs.readFileSync(gradle, 'utf8');

const codeM = src.match(/versionCode\s+(\d+)/);
const nameM = src.match(/versionName\s+"([^"]+)"/);
if (!codeM || !nameM) {
  console.error('读不到 versionCode / versionName，检查 android/app/build.gradle');
  process.exit(1);
}

const argv = process.argv.slice(2);
const notesIdx = argv.indexOf('--notes');
const notes = notesIdx >= 0 ? argv[notesIdx + 1] || '' : '';

/** 更新说明也可以写在 RELEASE_NOTES.md，省得每次敲引号 */
let body = notes;
const notesFile = path.join(root, 'RELEASE_NOTES.md');
if (!body && fs.existsSync(notesFile)) {
  body = fs.readFileSync(notesFile, 'utf8').trim();
}

const manifest = {
  versionCode: Number(codeM[1]),
  versionName: nameM[1],
  notes: body,
  publishedAt: new Date().toISOString(),
};

const text = JSON.stringify(manifest, null, 2) + '\n';

if (argv.includes('--print')) {
  process.stdout.write(text);
} else {
  fs.writeFileSync(path.join(root, 'version.json'), text, 'utf8');
  console.log(`version.json → ${manifest.versionName} (${manifest.versionCode})`);
}
