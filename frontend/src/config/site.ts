/**
 * 全站唯一品牌、导航与首页模块总控配置
 * ------------------------------------------------------------
 * 后期运维修改指南（无需懂复杂组件，改这里即可全局生效）：
 * 1. 改网站名、副标、备案号、社交链接 -> 改 SITE_CONFIG
 * 2. 隐藏/新增/调整顶部导航顺序 -> 改 TOP_NAV_ITEMS（enabled: false 即可隐藏）
 * 3. 控制首页 Bento 展示哪些模块 -> 改 HOME_MODULES 开关
 * 4. 请勿修改 station.id（数据库字段映射），display name 可随时改
 */

export type StationId =
  | 'start'
  | 'river'
  | 'darkroom'
  | 'clock'
  | 'library'
  | 'tools'
  | 'studio';

export interface StationMeta {
  id: StationId;
  name: string;
  subtitle: string;
  route: string;
  line: 'life' | 'explore' | 'hub';
  x: number;
  y: number;
  tagline: string;
}

export const SITE_CONFIG = {
  ownerName: 'Kardy',
  /** 站名（随时可改） */
  title: 'Kardy',
  /** 品牌副标 */
  subtitle: 'DIGITAL SPACE · 2026',
  titleSuffix: 'Kardy',
  /** 首页 Hero 视觉主标语（也可以在「我的书桌 -> 站点与名片」在线修改） */
  hero: {
    statusText: '大三软工 · 在线折腾中',
    headlineLine1: '用代码造顺手的工具，',
    headlineHighlight: '用镜头定格慢半拍的光影',
  },
  footer: {
    copyright: '© 2026 Kardy · 个人数字空间',
    icpNumber: '', // 上线后填入 ICP 备案号
    psbNumber: '', // 上线后填入公安联网备案号
  },
  social: [
    { label: 'GitHub', href: 'https://github.com/chz-0606', handle: '@chz-0606' },
    { label: 'Ros2Demo', href: 'https://github.com/chz-0606/Ros2Demo', handle: 'chz-0606/Ros2Demo' },
    { label: 'Email', href: 'mailto:hello@kardy.example', handle: 'hello@kardy.example' },
  ],
} as const;

/**
 * 顶部导航配置：全部直白易懂、绝不打谜语，不重复堆入口
 * 运维时把 enabled 改成 false 即可隐藏对应导航
 */
export const TOP_NAV_ITEMS = [
  { label: '首页', route: '/', matchExact: true, enabled: true },
  { label: '摄影', route: '/darkroom', matchExact: false, enabled: true },
  { label: '笔记', route: '/library', matchExact: false, enabled: true },
  { label: '随笔', route: '/river', matchExact: false, enabled: true },
  { label: '项目', route: '/studio', matchExact: false, enabled: true },
  { label: '工具', route: '/tools', matchExact: false, enabled: true },
  { label: '时间轴', route: '/timeline', matchExact: false, enabled: true },
  { label: '关于', route: '/start', matchExact: false, enabled: true },
] as const;

/**
 * 首页 Bento 模块显示开关（方便后期运维一键开关任意区块）
 */
export const HOME_MODULES = {
  photoRibbon: true,     // 相机光影交互横卷
  interactiveLab: true,  // 单片机 PWM / ROS2 迷你寻路实验室
  notesAndTil: true,     // 学习笔记与 TIL 便签
  quickTools: true,      // 6 个常用微工具快捷架
  timelinePulse: true,   // 时间脉搏与近期节点
  aboutFlipCard: true,   // 可翻转个人名片与装备
  riverAndCapsule: true, // 日常明信片与时光信封
} as const;

/** 内部板块元数据（供后端 station_id 映射、搜索面板与时间轴展示使用） */
export const STATIONS: StationMeta[] = [
  {
    id: 'start',
    name: '关于我',
    subtitle: '名片 · /now · 装备',
    route: '/start',
    line: 'hub',
    x: 10,
    y: 50,
    tagline: '立体名片、最近在忙什么、日常装备与单片机小灯。',
  },
  {
    id: 'river',
    name: '日常随笔',
    subtitle: '明信片 · 时光信封',
    route: '/river',
    line: 'life',
    x: 31,
    y: 22,
    tagline: '校园观察、可翻转明信片，以及写给未来的时光信封。',
  },
  {
    id: 'library',
    name: '学习笔记',
    subtitle: '长文 · TIL 便签',
    route: '/library',
    line: 'explore',
    x: 31,
    y: 78,
    tagline: '持续生长的技术笔记，以及 5 行就能发的今日小记。',
  },
  {
    id: 'clock',
    name: '时间轴',
    subtitle: '日历 · 精选胶片',
    route: '/timeline',
    line: 'hub',
    x: 50,
    y: 50,
    tagline: '年度脉搏热力图、公开日历节点与精选光影胶片。',
  },
  {
    id: 'darkroom',
    name: '摄影暗房',
    subtitle: '展墙 · 胶卷 · EXIF',
    route: '/darkroom',
    line: 'life',
    x: 69,
    y: 22,
    tagline: '保留原始画幅的相机作品墙、胶卷印样与暗色灯箱。',
  },
  {
    id: 'tools',
    name: '工具铺',
    subtitle: '微工具 · 共享资源',
    route: '/tools',
    line: 'explore',
    x: 69,
    y: 78,
    tagline: '纯前端零后端微工具架与带主观评语的精选资源库。',
  },
  {
    id: 'studio',
    name: '项目实验',
    subtitle: '作品 · ROS 2 交互',
    route: '/studio',
    line: 'hub',
    x: 90,
    y: 50,
    tagline: '软件、个人作品与硬件机器人互动展台。',
  },
];

export const STATION_MAP: Record<StationId, StationMeta> = Object.fromEntries(
  STATIONS.map((s) => [s.id, s]),
) as Record<StationId, StationMeta>;
