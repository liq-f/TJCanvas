/**
 * 课表视图：从教务处（1.tongji.edu.cn）拉取整学期课表，按周渲染成课程表。
 *
 * 数据获取分两步：
 *  1. getCurrentCalendar() 拿当前学期 + 节次时间
 *  2. getFullTimetable() 按周遍历（1..weekNum），合并出每门课的周次范围
 * 结果会按学期缓存在本机，避免每次进页面都重新拉 20 周。
 *
 * 布局用一个 CSS Grid：第 1 行是星期表头，之后每个节次一行。课程块用
 * `grid-row: start+1 / span 节数` 跨行，空槽位只画背景格子。
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Preferences } from '@capacitor/preferences';
import { AlertCircle, ChevronLeft, ChevronRight, Loader2, RefreshCw } from 'lucide-react';
import { isNative } from '../lib/platform';
import {
  jwStatus,
  loadCalendar,
  loadNodes,
  loadTimetable,
  loginJw,
  type CalendarInfo,
  type ClassNode,
  type ClassSlot,
} from '../lib/jwClient';

const DOW = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];

const PALETTE = [
  { bg: 'rgba(76,110,245,.14)', fg: '#3d4fe0', bar: '#4c6ef5' },
  { bg: 'rgba(16,150,120,.14)', fg: '#0b7d66', bar: '#12a184' },
  { bg: 'rgba(214,120,32,.15)', fg: '#a25f0f', bar: '#d97a1e' },
  { bg: 'rgba(140,80,200,.15)', fg: '#6d3ba8', bar: '#8a52c9' },
  { bg: 'rgba(200,60,90,.14)', fg: '#9e2d47', bar: '#c94363' },
  { bg: 'rgba(40,140,200,.14)', fg: '#196a95', bar: '#2b8cc4' },
  { bg: 'rgba(120,130,60,.16)', fg: '#606a1f', bar: '#828c30' },
];

function colorFor(key: string) {
  let h = 0;
  for (let i = 0; i < key.length; i += 1) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  return PALETTE[h % PALETTE.length];
}

const slotKey = (s: ClassSlot) => `${s.day}|${s.start}|${s.end}|${s.name}|${s.room}`;

type Cache = {
  calendarId: number;
  savedAt: number;
  slots: ClassSlot[];
  weeks: Record<string, number[]>;
  nodes: ClassNode[];
  calendar: CalendarInfo;
};

const cacheKey = (id: number) => `tj.tt.${id}`;

export default function TimetableView() {
  const native = isNative();
  const [loading, setLoading] = useState(true);
  const [progress, setProgress] = useState('');
  const [err, setErr] = useState('');
  const [calendar, setCalendar] = useState<CalendarInfo | null>(null);
  const [nodes, setNodes] = useState<ClassNode[]>([]);
  const [slots, setSlots] = useState<ClassSlot[]>([]);
  const [weeks, setWeeks] = useState<Map<string, number[]>>(new Map());
  const [week, setWeek] = useState(1);
  const [stale, setStale] = useState(false);
  const alive = useRef(true);

  const load = useCallback(async (force = false) => {
    setErr('');
    setLoading(true);
    setProgress('');
    try {
      const cal = await loadCalendar();
      if (!alive.current) return;
      setCalendar(cal);
      setWeek(cal.currentWeek || 1);

      if (!force) {
        const { value } = await Preferences.get({ key: cacheKey(cal.id) });
        if (value) {
          try {
            const c = JSON.parse(value) as Cache;
            if (c.calendarId === cal.id && c.slots?.length) {
              setSlots(c.slots);
              setNodes(c.nodes || []);
              setWeeks(new Map(Object.entries(c.weeks || {})));
              setStale(Date.now() - c.savedAt > 12 * 3600 * 1000);
              setLoading(false);
              return;
            }
          } catch {
            /* 缓存坏了就重新拉 */
          }
        }
      }

      const [nd, full] = await Promise.all([
        loadNodes(cal.id),
        loadTimetable(cal.id, cal.weekNum, (done, total) => {
          if (alive.current) setProgress(`${done}/${total} 周`);
        }),
      ]);
      if (!alive.current) return;
      setNodes(nd);
      setSlots(full.slots);
      setWeeks(full.weeks);
      setStale(false);

      const payload: Cache = {
        calendarId: cal.id,
        savedAt: Date.now(),
        slots: full.slots,
        weeks: Object.fromEntries(full.weeks),
        nodes: nd,
        calendar: cal,
      };
      await Preferences.set({ key: cacheKey(cal.id), value: JSON.stringify(payload) });
    } catch (e) {
      if (alive.current) setErr((e as Error).message);
    } finally {
      if (alive.current) setLoading(false);
    }
  }, []);

  const [hasSession, setHasSession] = useState<boolean | null>(null);
  const [connecting, setConnecting] = useState(false);

  useEffect(() => {
    alive.current = true;
    void (async () => {
      const st = await jwStatus().catch(() => ({ token: false }));
      if (!alive.current) return;
      setHasSession(st.token);
      if (st.token) await load();
      else setLoading(false);
    })();
    return () => {
      alive.current = false;
    };
  }, [load]);

  async function connect() {
    setConnecting(true);
    setErr('');
    try {
      await loginJw();
      setHasSession(true);
      await load(true);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setConnecting(false);
    }
  }

  const todayDow = useMemo(() => {
    const d = new Date().getDay();
    return d === 0 ? 7 : d;
  }, []);

  const maxNode = useMemo(() => {
    const fromSlots = slots.reduce((m, s) => Math.max(m, s.end), 0);
    const fromNodes = nodes.reduce((m, n) => Math.max(m, n.node), 0);
    return Math.max(fromSlots, fromNodes, 12);
  }, [slots, nodes]);

  const nodeLabel = useCallback(
    (n: number) => {
      const hit = nodes.find((x) => x.node === n);
      return hit ? `${hit.begin}–${hit.end}` : '';
    },
    [nodes]
  );

  /** 跨节次课程的完整时间：取起始节的开始到结束节的结束 */
  const spanLabel = useCallback(
    (start: number, end: number) => {
      const a = nodes.find((x) => x.node === start);
      const b = nodes.find((x) => x.node === end) || a;
      if (!a || !b) return '';
      return `${a.begin}–${b.end}`;
    },
    [nodes]
  );

  const visible = useMemo(
    () =>
      slots.filter((s) => {
        const ws = weeks.get(slotKey(s));
        return !ws || ws.includes(week);
      }),
    [slots, weeks, week]
  );

  const totalWeeks = calendar?.weekNum || 20;

  if (hasSession === false) {
    return (
      <div className="empty card" style={{ marginTop: 10 }}>
        <AlertCircle size={26} />
        <div>还没有连接教务处</div>
        <div className="subtle" style={{ fontSize: 12, maxWidth: 420, textAlign: 'center' }}>
          课表和绩点来自 1.tongji.edu.cn，需要单独授权一次。
          {native ? '点下面按钮会打开统一身份认证。' : '点下面按钮会弹出浏览器窗口，登录完成后自动关闭。'}
        </div>
        {err && <div className="subtle" style={{ fontSize: 12, color: 'var(--danger)' }}>{err}</div>}
        <button className="btn btn-sm" data-variant="primary" onClick={() => void connect()} disabled={connecting}>
          {connecting ? <Loader2 size={13} className="spin" /> : <RefreshCw size={13} />}
          {connecting ? '等待登录…' : '登录教务处'}
        </button>
      </div>
    );
  }

  if (loading && !slots.length) {
    return (
      <div className="empty card" style={{ marginTop: 10 }}>
        <Loader2 size={26} className="spin" />
        <div>正在从教务处读取课表…</div>
        <div className="subtle" style={{ fontSize: 12 }}>
          {progress ? `已读取 ${progress}` : '首次加载需要遍历整个学期，大约十几秒'}
        </div>
      </div>
    );
  }

  if (err) {
    return (
      <div className="empty card" style={{ marginTop: 10 }}>
        <AlertCircle size={26} />
        <div>课表加载失败</div>
        <div className="subtle" style={{ fontSize: 12, maxWidth: 420, textAlign: 'center' }}>
          {err}
        </div>
        <button className="btn btn-sm" data-variant="primary" onClick={() => void load(true)}>
          <RefreshCw size={13} /> 重试
        </button>
      </div>
    );
  }

  return (
    <div className="fade-in">
      <div className="tt-bar">
        <div className="tt-week">
          <button
            className="tt-nav"
            onClick={() => setWeek((w) => Math.max(1, w - 1))}
            disabled={week <= 1}
            aria-label="上一周"
          >
            <ChevronLeft size={15} />
          </button>
          <div style={{ minWidth: 96 }}>
            <div className="tt-week-num">
              第 {week} 周
              {calendar?.currentWeek === week && <span className="tt-now">本周</span>}
            </div>
            <div className="tt-week-sub">
              {calendar ? `${calendar.year} 学年 第 ${calendar.term} 学期` : ''}
            </div>
          </div>
          <button
            className="tt-nav"
            onClick={() => setWeek((w) => Math.min(totalWeeks, w + 1))}
            disabled={week >= totalWeeks}
            aria-label="下一周"
          >
            <ChevronRight size={15} />
          </button>
          {calendar && week !== calendar.currentWeek && (
            <button className="tt-today" onClick={() => setWeek(calendar.currentWeek)}>
              回到本周
            </button>
          )}
        </div>
        <button
          className="tt-refresh"
          onClick={() => void load(true)}
          title="重新从教务处拉取"
          disabled={loading}
        >
          <RefreshCw size={14} className={loading ? 'spin' : ''} />
        </button>
      </div>

      {stale && <div className="tt-stale">显示的是本机缓存，点右上角刷新可获取最新课表</div>}

      {visible.length > 0 && (
        <div className="tt-list">
          {DOW.map((d, i) => {
            const day = i + 1;
            const list = visible.filter((x) => x.day === day).sort((a, b) => a.start - b.start);
            if (!list.length) return null;
            return (
              <div className="tt-day" key={d} data-today={day === todayDow}>
                <div className="tt-day-head">
                  <span className="tt-day-name">{d}</span>
                  <span className="tt-day-count">{list.length} 节</span>
                </div>
                {list.map((s) => {
                  const c = colorFor(s.name);
                  return (
                    <div className="tt-card" key={slotKey(s)} style={{ borderLeftColor: c.bar }}>
                      <div className="tt-card-time">
                        {spanLabel(s.start, s.end) || `第 ${s.start} 节`}
                        <span className="tt-card-node">
                          {s.start === s.end ? `${s.start}` : `${s.start}-${s.end}`}
                        </span>
                      </div>
                      <div className="tt-card-body">
                        <div className="tt-card-name" style={{ color: c.fg }}>
                          {s.name}
                        </div>
                        <div className="tt-card-meta">
                          {[s.room, s.teacher].filter(Boolean).join(' · ') || '地点待定'}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      )}

      {visible.length === 0 ? (
        <div className="empty card" style={{ marginTop: 12 }}>
          <div>第 {week} 周没有课</div>
          <div className="subtle" style={{ fontSize: 12 }}>
            可能是放假、考试周，或者课表还没同步。
          </div>
        </div>
      ) : (
        <div className="tt-wrap">
          <div className="tt-grid">
            <div className="tt-corner">节次</div>
            {DOW.map((d, i) => (
              <div className="tt-dow" key={d} data-today={i + 1 === todayDow}>
                {d}
              </div>
            ))}

            {Array.from({ length: maxNode }, (_, i) => i + 1).map((n) => (
              <div className="tt-node" key={`n${n}`} style={{ gridRow: n + 1 }}>
                <div className="tt-node-n">{n}</div>
                <div className="tt-node-t">{nodeLabel(n)}</div>
              </div>
            ))}

            {Array.from({ length: maxNode }, (_, i) => i + 1).map((n) =>
              DOW.map((_, di) => (
                <div
                  className="tt-cell"
                  key={`c${n}-${di}`}
                  style={{ gridRow: n + 1, gridColumn: di + 2 }}
                  data-today={di + 1 === todayDow}
                />
              ))
            )}

            {visible.map((s) => {
              const c = colorFor(s.name);
              const span = Math.max(1, s.end - s.start + 1);
              return (
                <div
                  className="tt-course"
                  key={slotKey(s)}
                  style={{
                    gridColumn: s.day + 1,
                    gridRow: `${s.start + 1} / span ${span}`,
                    background: c.bg,
                    borderLeftColor: c.bar,
                    color: c.fg,
                  }}
                >
                  <div className="tt-course-name">{s.name}</div>
                  {s.room && <div className="tt-course-room">{s.room}</div>}
                  {s.teacher && <div className="tt-course-t">{s.teacher}</div>}
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="subtle tt-foot">
        共 {slots.length} 节课 · 数据来自教务处，进入页面自动同步
      </div>
    </div>
  );
}
