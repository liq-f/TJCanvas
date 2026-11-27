import { useMemo } from 'react';
import { GraduationCap, TrendingUp } from 'lucide-react';
import type { Dashboard } from '../lib/api';
import { courseColor, gpaOf } from '../lib/format';

export default function GradesView({ dash }: { dash: Dashboard }) {
  const rows = useMemo(() => {
    return dash.courses.map((c) => {
      const g = dash.grades[String(c.id)];
      const credits = c.credits || 0;
      return {
        course: c,
        score: g?.current ?? null,
        letter: g?.letter || '',
        credits,
      };
    });
  }, [dash]);

  const { gpa, totalCredits, avg } = useMemo(() => {
    let wsum = 0;
    let csum = 0;
    let ssum = 0;
    let n = 0;
    for (const r of rows) {
      if (r.score === null) continue;
      const cr = r.credits || 1;
      wsum += gpaOf(r.score) * cr;
      csum += cr;
      ssum += r.score;
      n += 1;
    }
    return {
      gpa: csum ? wsum / csum : 0,
      totalCredits: csum,
      avg: n ? ssum / n : 0,
    };
  }, [rows]);

  return (
    <div className="fade-in">
      <div className="grade-hero">
        <div className="gpa-card">
          <div>
            <div className="gpa-label">学期 GPA</div>
            <div className="gpa-value">{gpa ? gpa.toFixed(2) : '—'}</div>
          </div>
          <div className="gpa-foot">
            加权 {totalCredits} 学分 · 平均分 {avg ? avg.toFixed(1) : '—'}
          </div>
        </div>

        <div className="card" style={{ padding: '18px 20px' }}>
          <div className="side-head" style={{ marginBottom: 10 }}>
            <div className="side-title">
              <TrendingUp size={13} /> 分档分布
            </div>
          </div>
          <Dist rows={rows} />
        </div>
      </div>

      <div className="card" style={{ overflow: 'hidden' }}>
        <table className="grade-table">
          <thead>
            <tr>
              <th style={{ width: '46%' }}>课程</th>
              <th>学分</th>
              <th>得分</th>
              <th>等级</th>
              <th>绩点</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.course.id}>
                <td>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                    <span
                      style={{
                        width: 7,
                        height: 7,
                        borderRadius: 2,
                        background: courseColor(r.course.id, r.course.color),
                        flex: 'none',
                      }}
                    />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 550, fontSize: 13 }}>{r.course.name}</div>
                      <div className="subtle" style={{ fontSize: 11 }}>
                        {r.course.teacher || r.course.course_code}
                      </div>
                    </div>
                  </div>
                </td>
                <td className="subtle" style={{ fontVariantNumeric: 'tabular-nums' }}>
                  {r.credits || '—'}
                </td>
                <td className="score-cell" data-low={r.score !== null && r.score < 70}>
                  {r.score === null ? '—' : r.score}
                </td>
                <td>
                  <span className="letter" data-good={Boolean(r.letter && /^A/.test(r.letter))}>
                    {r.letter || '—'}
                  </span>
                </td>
                <td className="subtle" style={{ fontVariantNumeric: 'tabular-nums' }}>
                  {r.score === null ? '—' : gpaOf(r.score).toFixed(1)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div
        className="subtle"
        style={{ marginTop: 14, fontSize: 11.5, display: 'flex', gap: 6, alignItems: 'center' }}
      >
        <GraduationCap size={12} />
        绩点按同济常见 4.0 制换算（90+ = 4.0，85+ = 3.7，…），仅作参考，以教务系统为准。
      </div>
    </div>
  );
}

function Dist({ rows }: { rows: { score: number | null }[] }) {
  const buckets = [
    { label: '90+', min: 90, color: 'var(--ok)' },
    { label: '85–89', min: 85, color: '#4CAF8E' },
    { label: '80–84', min: 80, color: 'var(--accent)' },
    { label: '70–79', min: 70, color: 'var(--warn)' },
    { label: '<70', min: 0, color: 'var(--danger)' },
  ];
  const counts = buckets.map((b, i) => {
    const max = i === 0 ? 101 : buckets[i - 1].min;
    return rows.filter((r) => r.score !== null && r.score >= b.min && r.score < max).length;
  });
  const total = Math.max(1, rows.filter((r) => r.score !== null).length);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
      {buckets.map((b, i) => (
        <div key={b.label} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span
            className="subtle"
            style={{ width: 44, fontSize: 11, fontVariantNumeric: 'tabular-nums', flex: 'none' }}
          >
            {b.label}
          </span>
          <div className="progress-track" style={{ height: 7, flex: 1 }}>
            <div
              className="progress-fill"
              style={{ width: `${(counts[i] / total) * 100}%`, background: b.color }}
            />
          </div>
          <span
            className="subtle"
            style={{
              width: 14,
              textAlign: 'right',
              fontSize: 11,
              fontVariantNumeric: 'tabular-nums',
              flex: 'none',
            }}
          >
            {counts[i]}
          </span>
        </div>
      ))}
    </div>
  );
}
