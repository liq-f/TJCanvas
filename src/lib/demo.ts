/**
 * 演示数据（App 内置）。
 * 与 server/demo.js 保持同样的课程与作业结构，日期相对当前时间滚动生成。
 */
import type { Course, Assignment, Announcement, Dashboard, ReplayLesson } from './api';

const DAY = 86400_000;
const now = () => Date.now();

function iso(offsetDays: number, hour = 23, minute = 59): string {
  const d = new Date(now() + offsetDays * DAY);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

const COURSES: Course[] = [
  {
    id: 5000281001101,
    name: 'Python光子学模拟',
    course_code: '5000281001101',
    color: '#4C6EF5',
    teacher: '张众',
    term: '2026-2027学年 第1学期',
    credits: 3,
    schedule: '周二 3-4节 · 四平路校区 物理馆 302',
    progress: 0.62,
  },
  {
    id: 5000281001201,
    name: '电磁场与电磁波',
    course_code: '5000281001201',
    color: '#E8590C',
    teacher: '李宏强',
    term: '2026-2027学年 第1学期',
    credits: 3.5,
    schedule: '周一 1-2节 · 四平路校区 南楼 214',
    progress: 0.55,
  },
  {
    id: 5000281001301,
    name: '量子力学',
    course_code: '5000281001301',
    color: '#7048E8',
    teacher: '陈宇翱',
    term: '2026-2027学年 第1学期',
    credits: 4,
    schedule: '周三 3-4节 · 四平路校区 物理馆 201',
    progress: 0.48,
  },
  {
    id: 5000281001401,
    name: '信号与系统',
    course_code: '5000281001401',
    color: '#0CA678',
    teacher: '王中元',
    term: '2026-2027学年 第1学期',
    credits: 3,
    schedule: '周四 5-6节 · 嘉定校区 电信楼 105',
    progress: 0.71,
  },
  {
    id: 5000281001501,
    name: '大学物理实验（下）',
    course_code: '5000281001501',
    color: '#1098AD',
    teacher: '刘要稳',
    term: '2026-2027学年 第1学期',
    credits: 1.5,
    schedule: '周五 7-8节 · 四平路校区 物理实验中心',
    progress: 0.8,
  },
  {
    id: 5000281001601,
    name: '中国近现代史纲要',
    course_code: '5000281001601',
    color: '#C2255C',
    teacher: '赵明',
    term: '2026-2027学年 第1学期',
    credits: 2,
    schedule: '周五 1-2节 · 四平路校区 综合楼 401',
    progress: 0.66,
  },
];

let aid = 900000;
function A(
  courseId: number,
  name: string,
  dueOffset: number | null,
  points: number,
  extra: Partial<Assignment> & { time?: [number, number] } = {}
): Assignment {
  const { time, ...rest } = extra;
  return {
    id: (aid += 1),
    course_id: courseId,
    name,
    due_at: dueOffset === null ? null : iso(dueOffset, ...(time || [23, 59])),
    points_possible: points,
    submission_types: ['online_upload'],
    html_url: '#',
    description: '',
    has_submitted_submissions: false,
    submission: null,
    ...rest,
  };
}

const ASSIGNMENTS: Assignment[] = [
  A(5000281001101, '第一次作业', 3, 100, {
    description:
      '使用 NumPy 实现一维 FDTD，模拟高斯脉冲在均匀介质中的传播；提交 .ipynb 与一份 2 页以内的结果分析。',
  }),
  A(5000281001101, '第二次作业', 16, 100, {
    description:
      '实现二维光子晶体带隙计算（平面波展开法），绘制 TE/TM 能带图并讨论带隙随填充率的变化。',
  }),
  A(5000281001101, '大作业', 34, 100, {
    description:
      '自选一个光子学器件（微环谐振腔 / 光子晶体波导 / 超表面），完成建模、仿真与报告，可组队（≤3 人）。',
  }),

  A(5000281001201, '第五章 习题', 1, 50, { submission_types: ['online_text_entry'] }),
  A(5000281001201, '期中测验（闭卷）', 9, 100, {
    submission_types: ['online_quiz'],
    time: [10, 0],
  }),
  A(5000281001201, '仿真实验：矩形波导场分布', 21, 60, {
    description: '用 COMSOL 或 MEEP 给出 BJ100 波导的 TE10 模场分布，截图 + 简短说明。',
  }),

  A(5000281001301, '第三次作业：角动量与自旋', 3, 40, {
    submission_types: ['online_text_entry'],
    description: '教材 4.12 / 4.18 / 4.25 三题。',
  }),
  A(5000281001301, '第四次作业：微扰论', 11, 40, { submission_types: ['online_text_entry'] }),
  A(5000281001301, '期末论文选题登记', 6, 10, { submission_types: ['online_text_entry'] }),

  A(5000281001401, 'Lab 4：采样与混叠', -1, 30, {
    description: '已在课上完成，请上传实验记录。',
  }),
  A(5000281001401, '第六章 作业', 5, 50),
  A(5000281001401, 'Lab 5：数字滤波器设计', 13, 30),

  A(5000281001501, '实验报告：迈克尔逊干涉仪', 3, 20, {
    description: '含原始数据表、不确定度分析与误差讨论。',
  }),
  A(5000281001501, '实验报告：弗兰克-赫兹实验', 18, 20),

  A(5000281001601, '读书报告：《乡土中国》', 5, 100, {
    description: '1500 字以上，需附 3 条以上原文引用。',
  }),
  A(5000281001601, '小组展示：改革开放专题', 25, 100),
];

const ANNOUNCEMENTS: Announcement[] = [
  {
    id: 1,
    course_id: 5000281001101,
    title: '第 12 周上机安排调整',
    message:
      '本周四的上机课改到周五 15:00，地点不变（物理馆 302）。请提前把作业一的代码 push 到课程 Git 仓库。',
    posted_at: new Date(now() - 5 * 3600_000).toISOString(),
    author: '张众',
  },
  {
    id: 2,
    course_id: 5000281001301,
    title: '期中考试范围与复习提纲',
    message: '覆盖第 1–5 章，重点：一维势阱、谐振子、角动量耦合。考试允许带一张 A4 手写公式纸。',
    posted_at: new Date(now() - 26 * 3600_000).toISOString(),
    author: '陈宇翱',
  },
  {
    id: 3,
    course_id: 5000281001401,
    title: 'Lab 5 预习材料已上传',
    message: '请在上课前阅读《数字滤波器设计》讲义第 3 节，并准备好 MATLAB 环境。',
    posted_at: new Date(now() - 2 * DAY).toISOString(),
    author: '王中元',
  },
  {
    id: 4,
    course_id: 5000281001601,
    title: '读书报告提交方式说明',
    message: '统一上传 PDF，命名格式：学号_姓名_乡土中国。截止时间见作业页面。',
    posted_at: new Date(now() - 3 * DAY).toISOString(),
    author: '赵明',
  },
];

const REPLAY: ReplayLesson[] = [
  {
    id: 'r1',
    course: 'Python光子学模拟',
    title: '第11讲 · 平面波展开法与带隙',
    date: iso(-2, 8, 0),
    minutes: 96,
    watched: 0.4,
  },
  {
    id: 'r2',
    course: '电磁场与电磁波',
    title: '第11讲 · 矩形波导与模式',
    date: iso(-3, 8, 0),
    minutes: 92,
    watched: 0,
  },
  {
    id: 'r3',
    course: '量子力学',
    title: '第11讲 · 自旋与角动量耦合',
    date: iso(-4, 8, 0),
    minutes: 104,
    watched: 0.15,
  },
  {
    id: 'r4',
    course: '信号与系统',
    title: '第11讲 · 采样定理与混叠',
    date: iso(-5, 8, 0),
    minutes: 88,
    watched: 1,
  },
];

export function buildDemo(): Omit<Dashboard, 'stats'> {
  return {
    demo: true,
    generated_at: now(),
    user: { name: '李同学', short_name: '李同学', avatar: null, school: '同济大学' },
    courses: COURSES,
    assignments: ASSIGNMENTS,
    announcements: ANNOUNCEMENTS,
    grades: {
      '5000281001101': { current: 92.5, possible: 100, letter: 'A', weight: 3 },
      '5000281001201': { current: 78, possible: 100, letter: 'B+', weight: 3.5 },
      '5000281001301': { current: 86, possible: 100, letter: 'A-', weight: 4 },
      '5000281001401': { current: 94, possible: 100, letter: 'A', weight: 3 },
      '5000281001501': { current: 88, possible: 100, letter: 'A-', weight: 1.5 },
      '5000281001601': { current: 85, possible: 100, letter: 'A-', weight: 2 },
    },
    files: [],
    replay: REPLAY,
  };
}
