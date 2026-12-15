import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  LayoutDashboard,
  BookOpen,
  GraduationCap,
  Video,
  CalendarRange,
  Settings as SettingsIcon,
  RefreshCw,
  Search,
  Megaphone,
  X,
  ExternalLink,
  Info,
} from 'lucide-react';
import { api, type AppConfig, type Assignment, type Dashboard } from './lib/api';
import { needsAction, registerCourseColors } from './lib/format';
import { applyTheme } from './lib/theme';
import HomeView from './views/HomeView';
import CoursesView from './views/CoursesView';
import CourseDetailView from './views/CourseDetailView';
import GradesView from './views/GradesView';
import ReplayView from './views/ReplayView';
import AnnouncementsView from './views/AnnouncementsView';
import TimetableView from './views/TimetableView';
import SettingsView from './views/SettingsView';
import LoginModal from './views/LoginModal';
import AssignmentModal from './views/AssignmentModal';
import UpdateModal from './views/UpdateModal';
import { DdlGroups } from './components/Ddl';
import { checkUpdate, skippedVersion, skipVersion, markChecked, type UpdateInfo } from './lib/update';

export type Route =
  | { name: 'home' }
  | { name: 'courses' }
  | { name: 'course'; id: string }
  | { name: 'grades' }
  | { name: 'timetable' }
  | { name: 'replay' }
  | { name: 'announce' }
  | { name: 'ddl' }
  | { name: 'settings' };

function parseHash(): Route {
  const raw = location.hash;
  // 进 App 先看课表：一天里最常被查的就是「下节课在哪」
  if (!raw || raw === '#') return { name: 'timetable' };
  const h = raw.replace(/^#\/?/, '');
  // 注意：'#/' 是「作业首页」的显式路由，不能和「没有 hash」混为一谈。
  // 之前两者都返回课表，导致点底栏「作业」时先渲染作业、随即被 hashchange
  // 打回课表，必须点第二次才停得住（第二次 hash 没变化，不再触发 hashchange）。
  if (!h) return { name: 'home' };
  const [seg, arg] = h.split('/');
  switch (seg) {
    case 'courses':
      return { name: 'courses' };
    case 'course':
      return arg ? { name: 'course', id: arg } : { name: 'courses' };
    case 'grades':
      return { name: 'grades' };
    case 'timetable':
      return { name: 'timetable' };
    case 'replay':
      return { name: 'replay' };
    case 'announce':
      return { name: 'announce' };
    case 'ddl':
      return { name: 'ddl' };
    case 'settings':
      return { name: 'settings' };
    default:
      return { name: 'home' };
  }
}

const NAV = [
  { key: 'home', label: '作业', icon: LayoutDashboard, group: '学习' },
  { key: 'courses', label: '课程', icon: BookOpen, group: '学习' },
  { key: 'timetable', label: '课表', icon: CalendarRange, group: '学习' },
  { key: 'grades', label: '成绩', icon: GraduationCap, group: '学习' },
  { key: 'announce', label: '通知', icon: Megaphone, group: '学习' },
  { key: 'replay', label: '录课回看', icon: Video, group: '资源' },
  { key: 'settings', label: '设置', icon: SettingsIcon, group: '资源' },
] as const;

/** 手机底栏：课表 / 作业 / 课程 / 通知 / 录播 / 成绩 */
const TAB_KEYS = ['timetable', 'home', 'courses', 'announce', 'replay', 'grades'];

export default function App() {
  const [route, setRoute] = useState<Route>(parseHash);
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [dash, setDash] = useState<Dashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [showLogin, setShowLogin] = useState(false);
  const [pick, setPick] = useState<Assignment | null>(null);
  const [q, setQ] = useState('');
  const [update, setUpdate] = useState<UpdateInfo | null>(null);

  // 每次启动都查一次有没有新版。失败静默——更新检查不该挡住正常使用。
  // 用户点过「跳过此版本」的号不再打扰。
  useEffect(() => {
    let alive = true;
    void (async () => {
      const r = await checkUpdate();
      if (!alive) return;
      void markChecked();
      if (r.status !== 'available') return;
      const skip = await skippedVersion();
      if (!alive || skip === r.info.versionCode) return;
      // 等首屏数据渲染完再弹，避免和加载骨架抢焦点
      setTimeout(() => alive && setUpdate(r.info), 1200);
    })();
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const onHash = () => setRoute(parseHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const go = useCallback((r: Route) => {
    const map: Record<string, string> = {
      home: '#/',
      courses: '#/courses',
      timetable: '#/timetable',
      grades: '#/grades',
      replay: '#/replay',
      announce: '#/announce',
      ddl: '#/ddl',
      settings: '#/settings',
    };
    location.hash = r.name === 'course' ? `#/course/${r.id}` : map[r.name];
    setRoute(r);
  }, []);

  const load = useCallback(async (soft = false) => {
    if (!soft) setLoading(true);
    try {
      const [c, d] = await Promise.all([api.config(), api.dashboard()]);
      setConfig(c);
      setDash(d);
      // 课程配色按稳定顺序登记，保证同一门课全站同色、不同课不撞色
      registerCourseColors(d.courses);
      setError('');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // 主题：明暗 + 配色都写到 <html> 上，CSS 变量负责换色
  useEffect(() => {
    applyTheme(config?.settings.theme, config?.settings.palette);
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!mq) return;
    const onChange = () => {
      if ((config?.settings.theme || 'auto') === 'auto') {
        applyTheme('auto', config?.settings.palette);
      }
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [config?.settings.theme, config?.settings.palette]);

  // Esc 关闭弹窗
  useEffect(() => {
    if (!showLogin && !pick) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowLogin(false);
        setPick(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showLogin, pick]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await api.refresh();
      await load(true);
    } finally {
      setTimeout(() => setRefreshing(false), 380);
    }
  }, [load]);

  // 逾期只算还没交的；已提交/已批改的过期作业不该在底栏一直亮红点
  const overdue = useMemo(
    () =>
      (dash?.assignments || []).filter(
        (a) => a.due_at && new Date(a.due_at).getTime() < Date.now() && needsAction(a)
      ).length,
    [dash]
  );

  const navBadge: Record<string, number> = { home: overdue };

  const filteredCourses = useMemo(() => {
    const list = dash?.courses || [];
    if (!q.trim()) return list;
    const k = q.trim().toLowerCase();
    return list.filter(
      (c) =>
        c.name.toLowerCase().includes(k) ||
        c.course_code.toLowerCase().includes(k) ||
        (c.teacher || '').toLowerCase().includes(k)
    );
  }, [dash, q]);

  const activeKey = route.name === 'course' ? 'courses' : route.name;

  return (
    <div className="shell">
      <aside className="rail">
        <div className="brand">
          <div className="brand-mark">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
              <path
                d="M4 7.5 12 3l8 4.5-8 4.5-8-4.5Z"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinejoin="round"
              />
              <path
                d="M4 12.5 12 17l8-4.5"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity=".72"
              />
              <path
                d="M4 17 12 21.5 20 17"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity=".45"
              />
            </svg>
          </div>
          <div className="brand-text">
            <div className="brand-name">济课</div>
            <div className="brand-sub">Tongji 课程中枢</div>
          </div>
        </div>

        {['学习', '资源'].map((g) => (
          <div key={g}>
            <div className="nav-group">{g}</div>
            {NAV.filter((n) => n.group === g).map((n) => {
              const Icon = n.icon;
              const badge = navBadge[n.key] || 0;
              return (
                <button
                  key={n.key}
                  className="nav-item"
                  data-active={activeKey === n.key}
                  onClick={() => go({ name: n.key } as Route)}
                  title={n.label}
                >
                  <Icon size={17} strokeWidth={1.9} />
                  <span>{n.label}</span>
                  {badge > 0 && <span className="nav-badge">{badge}</span>}
                </button>
              );
            })}
          </div>
        ))}

        <div className="rail-foot">
          <button
            className="user-chip"
            onClick={() => (config?.mode === 'none' ? setShowLogin(true) : go({ name: 'settings' }))}
          >
            <div className="avatar">
              {dash?.user.avatar ? (
                <img src={dash.user.avatar} alt="" />
              ) : (
                (dash?.user.name || '同').slice(0, 1)
              )}
            </div>
            <div className="user-text" style={{ minWidth: 0, textAlign: 'left' }}>
              <div className="user-name">{dash?.user.name || '未登录'}</div>
              <div className="user-meta">
                {config?.mode === 'none'
                  ? '点击登录同济账号'
                  : config?.mode === 'token'
                  ? '个人访问令牌'
                  : '统一身份认证'}
              </div>
            </div>
          </button>
        </div>
      </aside>

      <main className="main">
        <div className="main-inner">
          {dash?.demo && (
            <div className="demo-banner">
              <Info size={15} />
              <span>
                当前展示的是<strong>演示数据</strong>
                {dash.authError ? `（${dash.authError}）` : ''}。登录后自动切换为你的真实课程。
              </span>
              <button onClick={() => setShowLogin(true)}>立即登录</button>
            </div>
          )}

          {error && (
            <div className="error-box" style={{ marginBottom: 18 }}>
              {error} ——{' '}
              <button
                onClick={() => void load()}
                style={{ textDecoration: 'underline', fontWeight: 600 }}
              >
                重试
              </button>
            </div>
          )}

          {loading && !dash ? (
            <LoadingSkeleton />
          ) : (
            <>
              {route.name !== 'settings' &&
                route.name !== 'replay' &&
                route.name !== 'timetable' && (
                <div className="topbar">
                  <div>
                    <h1 className="greet">
                      {route.name === 'home' ? (
                        <>
                          {greeting()}，<em>{dash?.user.short_name || dash?.user.name || '同学'}</em>
                        </>
                      ) : route.name === 'courses' ? (
                        '我的课程'
                      ) : route.name === 'grades' ? (
                        '成绩'
                      ) : route.name === 'announce' ? (
                        '通知公告'
                      ) : route.name === 'ddl' ? (
                        '全部截止'
                      ) : (
                        '课程详情'
                      )}
                    </h1>
                    <div className="subtle">
                      {route.name === 'home'
                        ? `${todayLabel()} · 第 ${weekNo()} 教学周`
                        : route.name === 'courses'
                        ? `共 ${dash?.courses.length || 0} 门课程在修`
                        : route.name === 'grades'
                        ? '按学分加权计算，仅供参考'
                        : route.name === 'announce'
                        ? '来自教务处 1 系统的通知公告'
                        : ''}
                    </div>
                  </div>
                  <div className="topbar-actions">
                    {route.name === 'courses' && (
                      <div className="search-wrap">
                        <Search size={14} />
                        <input
                          className="search-input"
                          placeholder="搜索课程 / 教师"
                          value={q}
                          onChange={(e) => setQ(e.target.value)}
                        />
                      </div>
                    )}
                    <button
                      className="icon-btn"
                      onClick={() => void refresh()}
                      data-spin={refreshing}
                      title="刷新数据"
                    >
                      <RefreshCw size={15} />
                    </button>
                    <button
                      className="icon-btn icon-btn-emblem"
                      onClick={() =>
                        config?.mode === 'none' ? setShowLogin(true) : go({ name: 'settings' })
                      }
                      title="设置"
                    >
                      <img src="/tongji-emblem.png" alt="同济" />
                    </button>
                  </div>
                </div>
              )}

              {dash && route.name === 'home' && (
                <HomeView
                  dash={dash}
                  onPick={setPick}
                  onCourse={(id) => go({ name: 'course', id: String(id) })}
                  onAllDdl={() => go({ name: 'ddl' })}
                  onAllAnn={() => go({ name: 'announce' })}
                />
              )}

              {dash && route.name === 'courses' && (
                <CoursesView
                  dash={dash}
                  courses={filteredCourses}
                  onOpen={(id) => go({ name: 'course', id: String(id) })}
                />
              )}

              {dash && route.name === 'course' && (
                <CourseDetailView
                  courseId={route.id}
                  dash={dash}
                  onBack={() => go({ name: 'courses' })}
                  onPick={setPick}
                />
              )}

              {dash && route.name === 'grades' && (
                <GradesView gpaScale={config?.settings.gpaScale} dash={dash} />
              )}

              {route.name === 'timetable' && <TimetableView />}

              {route.name === 'announce' && <AnnouncementsView />}

              {dash && route.name === 'ddl' && (
                <div className="fade-in">
                  <DdlGroups assignments={dash.assignments} courses={dash.courses} onPick={setPick} />
                </div>
              )}

              {route.name === 'replay' && <ReplayView dash={dash} />}

              {config && route.name === 'settings' && (
                <SettingsView
                  config={config}
                  onChanged={() => void load()}
                  onLogin={() => setShowLogin(true)}
                  onBack={() => go({ name: 'home' })}
                  onShowUpdate={(info) => setUpdate(info)}
                />
              )}
            </>
          )}
        </div>
      </main>

      <nav className="tabbar">
        {TAB_KEYS.map((k) => NAV.find((n) => n.key === k)!).map((n) => {
          const Icon = n.icon;
          const badge = navBadge[n.key] || 0;
          return (
            <button
              key={n.key}
              className="tab"
              data-active={activeKey === n.key}
              onClick={() => go({ name: n.key } as Route)}
            >
              <Icon size={20} strokeWidth={activeKey === n.key ? 2.3 : 1.8} />
              <span>{n.label === '录课回看' ? '录播' : n.label}</span>
              {badge > 0 && <i className="tab-badge">{badge}</i>}
            </button>
          );
        })}
      </nav>

      {showLogin && (
        <LoginModal
          onClose={() => setShowLogin(false)}
          onDone={() => {
            setShowLogin(false);
            // 通知设备闸门复查：冷启动时闸门因为「还没登录」放行了，
            // 现在登录成功，得补做一次绑定检查，否则绑定永远不生效。
            window.dispatchEvent(new Event('tj:login'));
            void load();
          }}
          mode={config?.mode || 'none'}
        />
      )}

      {pick && dash && (
        <AssignmentModal assignment={pick} dash={dash} onClose={() => setPick(null)} />
      )}

      {update && (
        <UpdateModal
          info={update}
          onClose={() => setUpdate(null)}
          onSkip={() => {
            void skipVersion(update.versionCode);
            setUpdate(null);
          }}
        />
      )}
    </div>
  );
}

function greeting(): string {
  const h = new Date().getHours();
  if (h < 5) return '夜深了';
  if (h < 11) return '早上好';
  if (h < 13) return '中午好';
  if (h < 18) return '下午好';
  return '晚上好';
}

function todayLabel(): string {
  const d = new Date();
  const w = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d.getDay()];
  return `${d.getMonth() + 1} 月 ${d.getDate()} 日 ${w}`;
}

function weekNo(): number {
  // 同济 2026-2027 学年第一学期约 9 月 7 日开学
  const start = new Date(new Date().getFullYear(), 8, 7);
  const now = new Date();
  if (now < start) return 1;
  return Math.floor((now.getTime() - start.getTime()) / (7 * 86400_000)) + 1;
}

function LoadingSkeleton() {
  return (
    <div className="fade-in">
      <div className="sk-line skeleton" style={{ width: 260, height: 30, marginBottom: 22 }} />
      <div style={{ display: 'grid', gridTemplateColumns: '1.55fr 1fr', gap: 14 }}>
        <div className="skeleton" style={{ height: 208 }} />
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="skeleton" style={{ height: 97 }} />
          ))}
        </div>
      </div>
      <div className="skeleton" style={{ height: 130, marginTop: 30 }} />
      <div className="skeleton" style={{ height: 220, marginTop: 22 }} />
    </div>
  );
}

export { X, ExternalLink };
