import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  BookOpen,
  BookOpenCheck,
  CloudDownload,
  KeyRound,
  GraduationCap,
  ImagePlus,
  Loader2,
  Minus,
  Plus,
  RotateCcw,
  ScanText,
  Sparkles,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import { isNative } from '../lib/platform';
import {
  computeGpa,
  gpaWith,
  loadGradeRows,
  newRowId,
  pointToScale,
  projectGpa,
  saveGradeRows,
  type GpaScale,
  type GradeRow,
} from '../lib/grades';
import {
  dedupeParsed,
  ocrAvailable,
  parseGradeText,
  recognizeGrades,
  type ParsedRow,
} from '../lib/ocr';
import { jwStatus, loadGrades, loginJw, type JwGrades } from '../lib/jwClient';
import type { Dashboard } from '../lib/api';

export default function GradesView({
  gpaScale,
  dash,
}: {
  gpaScale?: string;
  dash?: Dashboard | null;
}) {
  const native = isNative();
  const [rows, setRows] = useState<GradeRow[]>([]);
  const [scale, setScale] = useState<GpaScale>(gpaScale === '5.0' ? '5.0' : '4.0');
  const [ready, setReady] = useState(false);
  const [importing, setImporting] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [showPaste, setShowPaste] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [parsed, setParsed] = useState<ParsedRow[] | null>(null);
  const [scanning, setScanning] = useState(false);
  const [termPick, setTermPick] = useState('');

  useEffect(() => {
    void (async () => {
      const r = await loadGradeRows();
      setRows(r);
      setReady(true);
      // 第一次进成绩页（本地还没有记录）时，如果教务处已授权就直接拉一次，
      // 省得同学还要自己点一下「从教务处导入」。
      if (!r.length) {
        const st = await jwStatus().catch(() => ({ token: false }));
        if (st.token) void importFromJw();
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const persist = useCallback((next: GradeRow[]) => {
    setRows(next);
    void saveGradeRows(next);
  }, []);

  const result = useMemo(() => computeGpa(rows, scale), [rows, scale]);
  const proj = useMemo(
    () => projectGpa(rows, scale, termPick || undefined),
    [rows, scale, termPick]
  );

  function patchRow(id: string, p: Partial<GradeRow>) {
    persist(rows.map((r) => (r.id === id ? { ...r, ...p } : r)));
  }

  function addRow() {
    persist([...rows, { id: newRowId(), name: '', credits: 2, score: null }]);
  }

  function removeRow(id: string) {
    persist(rows.filter((r) => r.id !== id));
  }

  function clearAll() {
    if (!confirm('清空所有课程成绩？这个操作不能撤销。')) return;
    persist([]);
  }

  /** 桌面端没有教务处直连，退一步用 Canvas 的总评成绩起个头 */
  function importFromCanvas() {
    if (!dash) return;
    const incoming: GradeRow[] = [];
    for (const c of dash.courses) {
      const g = dash.grades[String(c.id)];
      if (!g || g.current === null || g.current === undefined) continue;
      incoming.push({
        id: newRowId(),
        name: c.name,
        credits: c.credits || 0,
        score: Number(g.current),
        note: g.letter || undefined,
        fromJw: true,
        term: c.term,
      });
    }
    if (!incoming.length) {
      setErr('Canvas 上没有可用的总评成绩');
      return;
    }
    const byName = new Map(rows.map((r) => [r.name.trim(), r]));
    for (const item of incoming) byName.set(item.name.trim(), item);
    persist([...byName.values()]);
    setMsg(`已从 Canvas 导入 ${incoming.length} 门成绩（仅供参考，可能不全）`);
  }

  async function importFromJw(relogin = false) {
    setImporting(true);
    setErr('');
    setMsg('');
    try {
      if (relogin) await loginJw();
      const g: JwGrades = await loadGrades();
      const incoming: GradeRow[] = [];
      for (const item of g.terms) {
        const score = item.score;
        if (score === null && !item.scoreText) continue;
        incoming.push({
          id: newRowId(),
          name: item.name,
          credits: item.credits || 0,
          score,
          point: item.gradePoint,
          note: item.scoreText || undefined,
          fromJw: true,
          term: item.termName,
          kind: item.kind || undefined,
        });
      }
      if (!incoming.length) throw new Error('教务处没有返回成绩，可能本学期还没出分');

      // 同名课程以教务处为准，其余手动录入的保留
      const byName = new Map(rows.map((r) => [r.name.trim(), r]));
      for (const item of incoming) byName.set(item.name.trim(), item);
      const merged = [...byName.values()].sort((a, b) =>
        (b.term || '').localeCompare(a.term || '', 'zh-Hans-CN')
      );
      persist(merged);
      setMsg(`已从教务处导入 ${incoming.length} 门成绩`);
    } catch (e) {
      const m = (e as Error).message || '导入失败';
      setErr(/会话|登录|session|学号/.test(m) ? `${m}（可点「登录教务处」重新授权）` : m);
    } finally {
      setImporting(false);
    }
  }

  /** 识别/粘贴的结果先给用户确认，再决定要不要并进成绩单 */
  function applyParsed(items: ParsedRow[]) {
    if (!items.length) {
      setErr('没有从这段内容里认出课程，试试只保留「课程名 学分 成绩」那几行');
      return;
    }
    const byName = new Map(rows.map((r) => [r.name.trim(), r]));
    let added = 0;
    for (const it of items) {
      const name = it.name.trim();
      if (!name) continue;
      const old = byName.get(name);
      byName.set(name, {
        id: old?.id || newRowId(),
        name,
        credits: it.credits || old?.credits || 0,
        score: it.score,
        point: it.point,
        note: it.note || old?.note,
        term: it.term || old?.term,
      });
      if (!old) added += 1;
    }
    persist([...byName.values()]);
    setParsed(null);
    setShowPaste(false);
    setPasteText('');
    setMsg(`已识别 ${items.length} 门课程（新增 ${added} 门，其余覆盖同名课程）`);
    setErr('');
  }

  async function scanImage(file: File) {
    setScanning(true);
    setErr('');
    setMsg('');
    try {
      const r = await recognizeGrades(file);
      if (!r.text.trim()) {
        setErr('这张图里没有识别到文字，换一张清晰点的截图试试');
        return;
      }
      const items = dedupeParsed(parseGradeText(r.text));
      if (!items.length) {
        setParsed(null);
        setPasteText(r.text);
        setShowPaste(true);
        setErr('识别到文字了，但没认出课程行。已把原文放进「粘贴文本」，可以手动改一改再导入。');
        return;
      }
      setParsed(items);
      // 确认弹窗由 showPaste 控制，识别成功也要把它打开，否则什么都不显示
      setShowPaste(true);
    } catch (e) {
      setErr((e as Error).message || '图片识别失败');
    } finally {
      setScanning(false);
    }
  }

  function parsePaste() {
    const items = dedupeParsed(parseGradeText(pasteText));
    if (!items.length) {
      setErr('这段文字里没有认出课程行。格式大概是「高等数学 5 92」这样一行一门。');
      return;
    }
    setParsed(items);
    setErr('');
  }

  const dist = result.dist;
  const maxDist = Math.max(1, ...dist.map((d) => d.count));
  const distColors = ['var(--ok)', '#4CAF8E', 'var(--accent)', '#7C8CF8', 'var(--warn)', '#E0A23C', 'var(--danger)'];

  return (
    <div className="fade-in">
      <div className="grade-hero">
        <div className="gpa-card">
          <div>
            <div className="gpa-label">加权绩点</div>
            {result.counted ? (
              <div className="gpa-value">{result.gpa.toFixed(2)}</div>
            ) : (
              <div className="gpa-value gpa-empty">尚未录入</div>
            )}
          </div>
          <div className="gpa-foot">
            {result.counted
              ? `${result.counted} 门 · ${result.credits} 学分 · 均分 ${result.avg.toFixed(1)}`
              : '添加课程后自动计算'}
          </div>
        </div>

        <div className="card" style={{ padding: '18px 20px' }}>
          <div className="side-head" style={{ marginBottom: 12 }}>
            <div className="side-title">
              <TrendingUp size={13} /> 分档分布
            </div>
            <div className="seg" style={{ flex: 'none' }}>
              {(['4.0', '5.0'] as const).map((s) => (
                <button key={s} data-on={scale === s} onClick={() => setScale(s)}>
                  {s}
                </button>
              ))}
            </div>
          </div>
          {result.counted === 0 ? (
            <div className="dist-empty">
              <TrendingUp size={18} />
              <div>录入成绩后，这里会显示各分数段的课程分布</div>
            </div>
          ) : (
          <div className="dist-bars">
            {dist.map((d, i) => (
              <div className="dist-col" key={d.label}>
                <div className="dist-n">{d.count || ''}</div>
                <div className="dist-track">
                  <div
                    className="dist-fill"
                    style={{
                      height: `${(d.count / maxDist) * 100}%`,
                      background: distColors[i],
                      opacity: d.count ? 1 : 0,
                    }}
                  />
                </div>
                <div className="dist-x">{d.label}</div>
              </div>
            ))}
          </div>
          )}
        </div>
      </div>

      {proj.terms.length > 1 && (
        <div className="card proj-card">
          <div className="proj-head">
            <div className="side-title">
              <Sparkles size={13} /> 这学期会怎么影响你的绩点
            </div>
            <select
              className="proj-select"
              value={termPick || proj.currentTerm}
              onChange={(e) => setTermPick(e.target.value)}
            >
              {proj.terms.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>

          <div className="proj-grid">
            <ProjStat
              label="本学期"
              value={proj.current.counted ? proj.current.gpa.toFixed(2) : '—'}
              sub={
                proj.current.counted
                  ? `${proj.current.counted} 门 · ${proj.current.credits} 学分`
                  : '还没有出分'
              }
            />
            <ProjStat
              label="累计绩点（不含本学期）"
              value={proj.before.counted ? proj.before.gpa.toFixed(2) : '—'}
              sub={proj.before.counted ? `${proj.before.counted} 门 · ${proj.before.credits} 学分` : '没有历史成绩'}
            />
            <ProjStat
              label="累计绩点（含本学期）"
              value={proj.after.counted ? proj.after.gpa.toFixed(2) : '—'}
              sub={proj.after.counted ? `${proj.after.counted} 门 · ${proj.after.credits} 学分` : ''}
              delta={proj.before.counted && proj.after.counted ? proj.delta : undefined}
            />
            <ProjStat
              label={`${proj.year || '本学年'}学年`}
              value={proj.yearAfter.counted ? proj.yearAfter.gpa.toFixed(2) : '—'}
              sub={
                proj.yearBefore.counted
                  ? `不含本学期 ${proj.yearBefore.gpa.toFixed(2)}`
                  : '本学年第一学期'
              }
              delta={proj.yearBefore.counted && proj.yearAfter.counted ? proj.yearDelta : undefined}
            />
          </div>

          <div className="proj-note">
            {proj.before.counted && proj.after.counted ? (
              Math.abs(proj.delta) < 0.005 ? (
                <>本学期成绩和累计绩点持平，稳住就行。</>
              ) : proj.delta > 0 ? (
                <>
                  这学期把你从 {proj.before.gpa.toFixed(2)} 拉到 {proj.after.gpa.toFixed(2)}，
                  <b> 提高 {proj.delta.toFixed(2)}</b>。学分越多的课越能拉动，优先保住高学分课。
                </>
              ) : (
                <>
                  这学期把你从 {proj.before.gpa.toFixed(2)} 压到 {proj.after.gpa.toFixed(2)}，
                  <b> 下降 {Math.abs(proj.delta).toFixed(2)}</b>。想补回来，得靠后面学期更高学分的课。
                </>
              )
            ) : (
              <>先把这学期和往年的成绩都录进来，这里才算得出「拉高/拉低」多少。</>
            )}
          </div>
        </div>
      )}

      <div className="gc-toolbar">
        <div>
          <div className="gc-title">
            <BookOpenCheck size={14} /> 我的成绩单
          </div>
          <div className="subtle" style={{ fontSize: 11.5, marginTop: 3 }}>
            Canvas 上的成绩常常不全，这里由你自己维护；改完立刻重算绩点。
          </div>
        </div>
        <div className="gc-actions">
          <button className="btn btn-sm" onClick={() => void importFromJw()} disabled={importing}>
            {importing ? <Loader2 size={13} className="spin" /> : <CloudDownload size={13} />}
            {importing ? '导入中' : '从教务处导入'}
          </button>
          <button
            className="btn btn-sm"
            data-variant="ghost"
            onClick={() => void importFromJw(true)}
            disabled={importing}
            title="重新登录教务处"
          >
            <KeyRound size={13} />
          </button>
          {!native && (
            <button className="btn btn-sm" data-variant="ghost" onClick={importFromCanvas} disabled={!dash} title="从 Canvas 导入">
              <BookOpen size={13} />
            </button>
          )}
          <button
            className="btn btn-sm"
            data-variant="ghost"
            onClick={() => setShowPaste(true)}
            title="粘贴成绩单文本识别"
          >
            <ScanText size={13} /> 文本识别
          </button>
          {ocrAvailable() && (
            <label className="btn btn-sm" data-variant="ghost" title="拍照/选图识别">
              {scanning ? <Loader2 size={13} className="spin" /> : <ImagePlus size={13} />}
              {scanning ? '识别中' : '图片识别'}
              <input
                type="file"
                accept="image/*"
                style={{ display: 'none' }}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  // 先把 File 交给 scanImage 再清空 input：部分 WebView 清空 value 后
                  // 会立刻回收 blob，导致后面读文件失败。
                  void scanImage(f).finally(() => {
                    e.target.value = '';
                  });
                }}
              />
            </label>
          )}
          <button className="btn btn-sm" onClick={addRow}>
            <Plus size={13} /> 添加课程
          </button>
          {rows.length > 0 && (
            <button className="btn btn-sm" data-variant="ghost" onClick={clearAll} title="清空">
              <RotateCcw size={13} />
            </button>
          )}
        </div>
      </div>

      {(msg || err) && (
        <div
          className={err ? 'error-box' : 'ok-box'}
          style={{ marginBottom: 14 }}
        >
          {err || msg}
        </div>
      )}

      {!ready ? (
        <div className="card" style={{ padding: 24 }}>
          <Loader2 size={14} className="spin" /> 正在读取本地成绩…
        </div>
      ) : rows.length === 0 ? (
        <div className="empty card">
          <GraduationCap size={26} />
          <div>还没有课程</div>
          <div className="subtle" style={{ fontSize: 12 }}>
            点「添加课程」手动录入，或从教务处一键导入。
          </div>
          <button className="btn btn-sm" data-variant="primary" onClick={addRow}>
            <Plus size={13} /> 添加第一门课
          </button>
        </div>
      ) : (
        <div className="card gc-table-wrap">
          <table className="grade-table gc-table">
            <thead>
              <tr>
                <th style={{ width: '42%' }}>课程</th>
                <th style={{ width: 78 }}>学分</th>
                <th style={{ width: 88 }}>成绩</th>
                <th style={{ width: 66 }}>绩点</th>
                <th style={{ width: 40 }} />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>
                    <input
                      className="gc-input"
                      value={r.name}
                      placeholder="课程名称"
                      onChange={(e) => patchRow(r.id, { name: e.target.value })}
                    />
                    {(r.term || r.kind) && (
                      <div className="subtle" style={{ fontSize: 10.5, marginTop: 3 }}>
                        {[r.term, r.kind].filter(Boolean).join(' · ')}
                        {r.fromJw ? ' · 教务处' : ''}
                      </div>
                    )}
                  </td>
                  <td>
                    <input
                      className="gc-input gc-num"
                      type="number"
                      min={0}
                      step={0.5}
                      value={Number.isFinite(r.credits) ? r.credits : ''}
                      onChange={(e) =>
                        patchRow(r.id, { credits: Number(e.target.value) || 0 })
                      }
                    />
                  </td>
                  <td>
                    <input
                      className="gc-input gc-num"
                      type="number"
                      min={0}
                      max={100}
                      placeholder={r.note || '—'}
                      value={r.score === null ? '' : r.score}
                      onChange={(e) => {
                        const v = e.target.value.trim();
                        patchRow(r.id, { score: v === '' ? null : Number(v) });
                      }}
                    />
                  </td>
                  <td className="subtle" style={{ fontVariantNumeric: 'tabular-nums' }}>
                    {r.score !== null && r.score !== undefined && r.credits
                      ? gpaWith(r.score, scale).toFixed(1)
                      : typeof r.point === 'number'
                        ? pointToScale(r.point, scale).toFixed(1)
                        : '—'}
                  </td>
                  <td>
                    <button
                      className="gc-del"
                      onClick={() => removeRow(r.id)}
                      title="删除"
                      aria-label="删除"
                    >
                      <Trash2 size={13} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div
        className="subtle"
        style={{ marginTop: 14, fontSize: 11.5, display: 'flex', gap: 6, alignItems: 'center' }}
      >
        <GraduationCap size={12} />
        绩点按同济常见 {scale} 制换算，加权方式为 Σ(绩点×学分)/Σ学分；仅供参考，以教务系统为准。
      </div>

      {showPaste && (
        <div className="overlay" onClick={() => !parsed && setShowPaste(false)}>
          <div className="modal" data-wide="true" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
              <div style={{ flex: 1 }}>
                <h2 className="modal-title" style={{ fontSize: 19 }}>
                  {parsed ? '确认要导入的课程' : '粘贴成绩单文本'}
                </h2>
                <div className="subtle" style={{ fontSize: 12, marginTop: 4 }}>
                  {parsed
                    ? '同名课程会被覆盖，其余保留。确认后直接并入成绩单。'
                    : '从教务系统成绩页全选复制过来就行，一行一门课，认得出「课程名 学分 成绩」。'}
                </div>
              </div>
              <button
                className="icon-btn"
                onClick={() => {
                  setShowPaste(false);
                  setParsed(null);
                }}
                style={{ width: 30, height: 30, flex: 'none' }}
              >
                <X size={14} />
              </button>
            </div>

            {parsed ? (
              <>
                <div className="parse-list">
                  {parsed.map((r, i) => (
                    <div className="parse-row" key={`${r.name}-${i}`}>
                      <span className="parse-name">{r.name}</span>
                      <span className="parse-num">{r.credits || '—'} 学分</span>
                      <span className="parse-score">
                        {r.score !== null ? r.score : r.note || '—'}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="modal-actions">
                  <button className="btn" data-variant="ghost" onClick={() => setParsed(null)}>
                    返回修改
                  </button>
                  <button className="btn" data-variant="primary" onClick={() => applyParsed(parsed)}>
                    导入这 {parsed.length} 门
                  </button>
                </div>
              </>
            ) : (
              <>
                <textarea
                  className="paste-area"
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  placeholder={'2025-2026学年第2学期\n高等数学 5 92\n大学物理 4 85\n形势与政策 0.5 优'}
                  spellCheck={false}
                />
                <div className="modal-actions">
                  <button className="btn" data-variant="ghost" onClick={() => setShowPaste(false)}>
                    取消
                  </button>
                  <button
                    className="btn"
                    data-variant="primary"
                    onClick={parsePaste}
                    disabled={!pasteText.trim()}
                  >
                    <ScanText size={13} /> 识别
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function ProjStat({
  label,
  value,
  sub,
  delta,
}: {
  label: string;
  value: string;
  sub?: string;
  delta?: number;
}) {
  return (
    <div className="proj-stat">
      <div className="proj-label">{label}</div>
      <div className="proj-value">
        {value}
        {typeof delta === 'number' && Math.abs(delta) >= 0.005 && (
          <span className="proj-delta" data-up={delta > 0}>
            {delta > 0 ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
            {Math.abs(delta).toFixed(2)}
          </span>
        )}
        {typeof delta === 'number' && Math.abs(delta) < 0.005 && (
          <span className="proj-delta" data-flat="true">
            <Minus size={12} />
            持平
          </span>
        )}
      </div>
      {sub && <div className="proj-sub">{sub}</div>}
    </div>
  );
}
