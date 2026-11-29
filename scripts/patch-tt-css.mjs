import fs from 'node:fs';

const P = 'src/styles.css';
let s = fs.readFileSync(P, 'utf8').replace(/\r\n/g, '\n');
const before = s.length;

function cut(startMark, endMark, label) {
  const i = s.indexOf(startMark);
  if (i < 0) throw new Error('start not found: ' + label);
  const j = s.indexOf(endMark, i);
  if (j < 0) throw new Error('end not found: ' + label);
  s = s.slice(0, i) + s.slice(j + endMark.length);
  console.log('cut', label, i, j + endMark.length);
}

cut('.tt-bar {', '.tt-foot {\n  margin-top: 12px;\n  font-size: 11px;\n  text-align: center;\n}\n', 'old tt block');
cut('  .tt-grid {\n    grid-template-columns: 38px repeat(7, minmax(0, 1fr));', '  .tt-week-num {\n    font-size: 14px;\n  }\n', 'old tt mobile');
cut('/* ============================================================\n   课表：手机上改成按天列表', '  .tt-list {\n    display: flex;\n  }\n}\n', 'tt-list block');

fs.writeFileSync(P, s);
console.log('before', before, 'after', s.length, 'removed', before - s.length);
