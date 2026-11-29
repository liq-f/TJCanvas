import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  BookOpenCheck,
  CloudDownload,
  KeyRound,
  GraduationCap,
  Loader2,
  Plus,
  RotateCcw,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { isNative } from '../lib/platform';
import {
  computeGpa,
  gpaWith,
  loadGradeRows,
  newRowId,
  pointToScale,
  saveGradeRows,
  type GpaScale,
  type GradeRow,
} from '../lib/grades';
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
    </div>
  );
}
