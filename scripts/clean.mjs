// 跨平台的目录删除：Windows 上 fs.rmSync 会静默失败，这里逐层 unlink + rmdir
import fs from 'node:fs';
import path from 'node:path';

function rm(target) {
  let st;
  try {
    st = fs.lstatSync(target);
  } catch {
    return; // 不存在就是已经干净了
  }
  if (!st.isDirectory()) {
    fs.unlinkSync(target);
    return;
  }
  for (const name of fs.readdirSync(target)) {
    rm(path.join(target, name));
  }
  fs.rmdirSync(target);
}

for (const target of process.argv.slice(2)) {
  rm(path.resolve(target));
  console.log('cleaned', target);
}
