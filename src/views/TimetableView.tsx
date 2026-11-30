/**
 * 课表视图：从教务处（1.tongji.edu.cn）拉取整学期课表，按周渲染成课程表。
 *
 * 数据获取分两步：
 *  1. getCurrentCalendar() 拿当前学期 + 节次时间（同济的作息表就在这里）
 *  2. getFullTimetable() 按周遍历（1..weekNum），合并出每门课的周次范围
 * 结果会按学期缓存在本机，避免每次进页面都重新拉 20 周。
 *
 * 布局照常见课程表 App：左边一列是节次号和上课时间，右边七列是周一到周日，
 * 课程块用 `grid-row: start+1 / span 节数` 跨行、`grid-column: day+1` 定位。
 * 手机上一列放不下七个窄列，改成横向滚动，并把时间列粘在左边。
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Preferences } from '@capacitor/preferences';
import { AlertCircle, ChevronLeft, ChevronRight, Loader2, RefreshCw } from 'lucide-react';
import { isNative } from '../lib/platform';
import { paletteAt, setPaletteSize, softPair } from '../lib/format';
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

const DOW = ['一', '二', '三', '四', '五', '六', '日'];
const DAY = 86400_000;

/**
 * 课表格子的配色：每门课一个色位，按课名首次出现的顺序分配。
 *
 * 之前是拿课名做哈希取色，8 个色、十来门课，撞色几乎必然——参考图里
 * 「体育（羽毛球）」和「中国近现代史纲要」就撞成了同一个橙红色，
 * 一眼分不清。改成按顺序登记后，同一门课的所有格子同色、不同课必不同色。
 */
function colorOf(index: number) {
  // 和课程卡片、通知小圆点共用同一份调色板，课表里的「高等数学」和
  // 课程列表里的「高等数学」是同一个颜色。
  return softPair(paletteAt(index));
}

const slotKey = (s: ClassSlot) => `${s.day}|${s.start}|${s.end}|${s.name}|${s.room}`;

/** 老师名去掉工号："王占山(01048)" → "王占山" */
const cleanTeacher = (t?: string) => (t || '').replace(/[（(][^)）]*[)）]/g, '').trim();

/**
 * 教室名清理：教务处的 roomName 有时带一长串备注，例如
 * "复旦大学邯郸校区【单周】二教214；【双周】在线；【15:25～17:05，第一周自2026年9月7日始】"
 * 格子里放不下，只留第一个地点，去掉方括号备注。
 */
const cleanRoom = (r?: string) => {
  const parts = (r || '')
    .split(/[;；]/)
    .map((x) => x.replace(/【[^】]*】/g, '').trim())
    .filter(Boolean);
  let v = parts.slice(0, 2).join(' / ');
  v = v.replace(/[，,、]\s*$/, '').trim();
  if (v.length > 22) v = `${v.slice(0, 22)}…`;
  return v;
};

type Cache = {
  v: number;
  calendarId: number;
  savedAt: number;
  slots: ClassSlot[];
  weeks: Record<string, number[]>;
  nodes: ClassNode[];
  calendar: CalendarInfo;
};

const cacheKey = (id: number) => `tj.tt.${id}`;

/** 缓存结构变了就加 1，旧缓存自动作废，避免拿没有周次信息的课表当全周有课 */
const CACHE_V = 3;

const pad = (n: number) => String(n).padStart(2, '0');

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
  const scrollRef = useRef<HTMLDivElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const [rowH, setRowH] = useState(58);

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
            if (c.v === CACHE_V && c.calendarId === cal.id && c.slots?.length) {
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
        v: CACHE_V,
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
    return Math.max(fromSlots, fromNodes, 10);
  }, [slots, nodes]);

  const nodeOf = useCallback(
    (n: number) => nodes.find((x) => x.node === n),
    [nodes]
  );

  // 教务处给的是「这门课在第几周上」，所以单双周、半学期的课只会出现在该出现的周。
  // 万一某节课没带周次信息，只有在整份课表都没有周次时才放宽（否则宁可不显示，
  // 免得把「这周其实没课」的课画出来）。
  const hasWeekInfo = weeks.size > 0;
  const visible = useMemo(
    () =>
      slots.filter((s) => {
        const ws = weeks.get(slotKey(s));
        if (!ws || !ws.length) return !hasWeekInfo;
        return ws.includes(week);
      }),
    [slots, weeks, week, hasWeekInfo]
  );

  /**
   * 课名 → 色位。按整学期课表里课名首次出现的顺序编号（不是按当前周），
   * 这样切周时颜色不会跳。超过 12 门课才会循环。
   */
  const colorIndex = useMemo(() => {
    const map = new Map<string, number>();
    const names = [...new Set(slots.map((s) => s.name))];
    names.forEach((n, i) => map.set(n, i));
    // 按本次课表里的课程数等分色环，保证同屏不撞色
    setPaletteSize(names.length);
    return map;
  }, [slots]);

  /**
   * 课表配色只按课名在整学期里首次出现的顺序分配色位。
   *
   * 曾经想和课程卡片共用 courseColor(id)：但教务处课表按课名、Canvas 课程
   * 按 id，两套顺序不同，同一屏里就会撞色（「高等数学」和「Python光子学模拟」
   * 都成了同一个红）。这里统一用一套顺序，保证同屏必不同色。
   */
  const colorFor = useCallback(
    (name: string) => colorOf(colorIndex.get(name) ?? 0),
    [colorIndex]
  );

  /**
   * 同一时段可能有两门课（单双周换教室、或者撞课）。按天把时间区间重叠的课
   * 分成并排的几列，避免两块颜色叠在一起看不清。
   */
  const lanes = useMemo(() => {
    const map = new Map<string, { lane: number; lanes: number }>();
    for (let day = 1; day <= 7; day += 1) {
      const list = visible
        .filter((s) => s.day === day)
        .sort((a, b) => a.start - b.start || a.end - b.end);
      let cluster: ClassSlot[] = [];
      let clusterEnd = -1;
      const flush = () => {
        if (!cluster.length) return;
        const n = cluster.length;
        cluster.forEach((s, i) => map.set(slotKey(s), { lane: i, lanes: n }));
        cluster = [];
      };
      for (const s of list) {
        if (cluster.length && s.start > clusterEnd) {
          flush();
          clusterEnd = -1;
        }
        cluster.push(s);
        clusterEnd = Math.max(clusterEnd, s.end);
      }
      flush();
    }
    return map;
  }, [visible]);

  const totalWeeks = calendar?.weekNum || 20;
  const isThisWeek = calendar?.currentWeek === week;

  /** 这一周的周一（教务处给了第 1 周周一的毫秒时间戳） */
  const weekDays = useMemo(() => {
    if (!calendar?.beginDay) return [];
    const monday = calendar.beginDay + (week - 1) * 7 * DAY;
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(monday + i * DAY);
      return { d, label: `${d.getMonth() + 1}/${d.getDate()}` };
    });
  }, [calendar, week]);

  // 手机横向滚动时，把今天那一列滚到可见区域中间
  useEffect(() => {
    const box = scrollRef.current;
    if (!box) return;
    if (box.scrollWidth <= box.clientWidth + 4) return;
    const el = box.querySelector<HTMLElement>('.tt-dow[data-today="true"]');
    if (!el) return;
    box.scrollLeft = Math.max(0, el.offsetLeft - box.clientWidth / 2 + el.offsetWidth / 2);
  }, [week, loading, slots.length]);

  // 让整周刚好铺满一屏：按可用高度算每节的行高，避免手机上一屏看不完
  useEffect(() => {
    const fit = () => {
      const box = scrollRef.current;
      const page = pageRef.current;
      if (!box || !page) return;
      const top = box.getBoundingClientRect().top;
      const footH = 34;
      const tabbar = window.innerWidth <= 820 ? 64 + 8 : 0;
      const avail = window.innerHeight - top - footH - tabbar;
      const rows = Math.max(1, maxNode);
      const next = Math.floor((avail - 40) / rows);
      setRowH(Math.min(58, Math.max(40, next)));
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [maxNode, loading, slots.length, week]);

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
    <div className="fade-in tt-page" ref={pageRef}>
      <div className="tt-head">
        <div className="tt-head-main">
          <div className="tt-page-name">我的课表</div>
          <div className="tt-title">
            <span className="tt-week">第 {week} 周</span>
            {!isThisWeek && <span className="tt-tag">非本周</span>}
            {calendar && week !== calendar.currentWeek && (
              <button className="tt-back" onClick={() => setWeek(calendar.currentWeek)}>
                回到本周
              </button>
            )}
          </div>
          <div className="tt-sub">
            {weekDays.length > 0
              ? `${weekDays[0].d.getFullYear()}/${weekDays[0].d.getMonth() + 1}/${weekDays[0].d.getDate()} 起`
              : calendar
              ? `${calendar.year} 学年 第 ${calendar.term} 学期`
              : ''}
          </div>
        </div>
        <div className="tt-actions">
          <button
            className="tt-nav"
            onClick={() => setWeek((w) => Math.max(1, w - 1))}
            disabled={week <= 1}
            aria-label="上一周"
          >
            <ChevronLeft size={16} />
          </button>
          <button
            className="tt-nav"
            onClick={() => setWeek((w) => Math.min(totalWeeks, w + 1))}
            disabled={week >= totalWeeks}
            aria-label="下一周"
          >
            <ChevronRight size={16} />
          </button>
          <button
            className="tt-refresh"
            onClick={() => void load(true)}
            title="重新从教务处拉取"
            disabled={loading}
          >
            <RefreshCw size={15} className={loading ? 'spin' : ''} />
          </button>
        </div>
      </div>

      {stale && <div className="tt-stale">显示的是本机缓存，点右上角刷新可获取最新课表</div>}

      {visible.length === 0 && (
        <div className="tt-empty">
          第 {week} 周没有课 · 可能是放假或考试周
        </div>
      )}

      <div className="tt-scroll" ref={scrollRef}>
        <div
          className="tt-grid"
          style={{
            ['--tt-row' as string]: `${rowH}px`,
            ['--rows' as string]: maxNode,
          }}
        >
          <div className="tt-corner">
            <span>节次</span>
          </div>
          {weekDays.map((w, i) => (
            <div className="tt-dow" key={i} data-today={i + 1 === todayDow}>
              <span className="tt-dow-n">{DOW[i]}</span>
              <span className="tt-dow-d">{w.label}</span>
            </div>
          ))}

          {Array.from({ length: maxNode }, (_, i) => i + 1).map((n) => {
            const node = nodeOf(n);
            return (
              <div className="tt-time" key={`t${n}`} style={{ gridRow: n + 1 }}>
                <span className="tt-time-n">{n}</span>
                {node && (
                  <>
                    <span className="tt-time-b">{node.begin}</span>
                    <span className="tt-time-e">{node.end}</span>
                  </>
                )}
              </div>
            );
          })}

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
            const teacher = cleanTeacher(s.teacher);
            const room = cleanRoom(s.room);
            const lane = lanes.get(slotKey(s)) || { lane: 0, lanes: 1 };
            return (
              <div
                className="tt-course"
                key={slotKey(s)}
                data-span={span}
                style={{
                  gridColumn: s.day + 1,
                  gridRow: `${s.start + 1} / span ${span}`,
                  background: c.bg,
                  color: c.fg,
                  ['--span' as string]: span,
                  ...(lane.lanes > 1
                    ? {
                        width: `calc(100% / ${lane.lanes} - 4px)`,
                        marginLeft: `calc(${lane.lane} * 100% / ${lane.lanes} + 2px)`,
                      }
                    : null),
                }}
                title={`${s.name}${teacher ? ` · ${teacher}` : ''}${s.room ? ` · ${s.room}` : ''}`}
              >
                <span className="tt-course-name">{s.name}</span>
                {teacher && <span className="tt-course-t">{teacher}</span>}
                {room && <span className="tt-course-room">@{room}</span>}
              </div>
            );
          })}
        </div>
      </div>

      <div className="tt-foot">
        共 {slots.length} 节课 · 作息时间取自同济教务处
      </div>
    </div>
  );
}
