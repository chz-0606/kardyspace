/**
 * 全站唯一核心配置文件（后期运维改站名、导览、首页开关只改这一个文件）
 * ------------------------------------------------------------
 * - 修改品牌名 / 副标 / Hero 标语 / 备案号：直接改 SITE_CONFIG
 * - 增删或隐藏顶栏导航项：修改 TOP_NAV_ITEMS（把 enabled 改为 false 即可隐藏）
 * - 增删或开关首页 Bento 卡片：修改 HOME_MODULES
 */

export type StationId =
  | 'start'
  | 'river'
  | 'darkroom'
  | 'clock'
  | 'library'
  | 'tools'
  | 'studio';

export interface TopNavItem {
  label: string;
  route: string;
  matchExact: boolean;
  enabled: boolean;
}

export interface StationMeta {
  id: StationId;
  name: string;
  enName: string;
  subtitle: string;
  line: 'life' | 'explore' | 'shared';
  route: string;
  description: string;
}

export const SITE_CONFIG = {
  title: 'Kardy Space',
  subtitle: 'DIGITAL SPACE · 2026',
  ownerName: 'Kardy',
  hero: {
    statusText: '在线探索 · 记录此刻',
    headlineLine1: '装下日常光影与多元热爱，',
    headlineHighlight: '搭一座陪自己很久的数字空间',
  },
  social: [
    { label: 'GitHub', href: 'https://github.com/chz-0606' },
  ],
  footer: {
    copyright: '© 2026 Kardy Space · 自由生长的个人数字空间',
    icpNumber: '', // 备案通过后填入，例如：京ICP备XXXXXXXX号
    psbNumber: '',
  },
} as const;

/**
 * 顶栏主导航（一眼看懂每个板块，把 enabled 改为 false 即可一键下线对应入口）
 */
export const TOP_NAV_ITEMS: TopNavItem[] = [
  { label: '首页', route: '/', matchExact: true, enabled: true },
  { label: '日历', route: '/timeline', matchExact: false, enabled: true },
  { label: '摄影', route: '/darkroom', matchExact: false, enabled: true },
  { label: '私藏', route: '/shelf', matchExact: false, enabled: true },
  { label: '笔记', route: '/library', matchExact: false, enabled: true },
  { label: '随笔', route: '/river', matchExact: false, enabled: true },
  { label: '工具', route: '/tools', matchExact: false, enabled: true },
  { label: '中转', route: '/drop', matchExact: false, enabled: true },
  { label: '关于', route: '/start', matchExact: false, enabled: true },
];

/**
 * 首页 Bento 卡片显隐开关（后期增删首页模块只需改这里的 true/false，排版自动跨列补位）
 */
export const HOME_MODULES = {
  photoRibbon: true,     // 相机摄影精选手风琴横卷
  todayJournal: true,    // 今日手帐 / 最近的日子（本周7天小日历 + 速记/倒计时）
  notesAndTil: true,     // 学习笔记与 TIL 便签卡
  mediaShelf: true,      // 多元兴趣私藏架精选（书影音/游戏/番剧）
  monthRecap: true,      // 本月回望与重点倒计时
  bookmarkDock: true,    // 快捷书签与微工具直达舱
  aboutFlipCard: true,   // 可翻转个人名片
  riverAndCapsule: true, // 日常明信片与封蜡时光信封
} as const;

/**
 * 兼容后端 API station_id 的板块元数据（用于搜索与标签归类）
 */
export const STATIONS: StationMeta[] = [
  {
    id: 'start',
    name: '关于我',
    enName: 'ABOUT',
    subtitle: '名片 · /now · /uses',
    line: 'shared',
    route: '/start',
    description: '个人简介、此刻近况 /now 与日常顺手好物清单 /uses。',
  },
  {
    id: 'darkroom',
    name: '摄影暗房',
    enName: 'DARKROOM',
    subtitle: '光影展墙 · 胶卷印样',
    line: 'life',
    route: '/darkroom',
    description: '保留原始画幅比例的摄影作品墙、成卷印样与暗色灯箱。',
  },
  {
    id: 'library',
    name: '笔记与 TIL',
    enName: 'NOTES',
    subtitle: '长文沉淀 · 今日小记',
    line: 'explore',
    route: '/library',
    description: '结构化技术/读书笔记与 5 分钟写完的 TIL 便签流。',
  },
  {
    id: 'river',
    name: '日常随笔',
    enName: 'JOURNAL',
    subtitle: '生活碎片 · 时光信封',
    line: 'life',
    route: '/river',
    description: '慢下来的生活记录、可翻看背面的明信片，以及寄给未来的信。',
  },
  {
    id: 'clock',
    name: '日历与时间轴',
    enName: 'CALENDAR',
    subtitle: '标注事件 · 倒计时 · 胶片',
    line: 'shared',
    route: '/timeline',
    description: '支持点击日期直接标注、公私分层视图、往年今日与精选胶片。',
  },
  {
    id: 'tools',
    name: '工具与书签',
    enName: 'UTILITIES',
    subtitle: '纯前端微工具 · 公私书签舱',
    line: 'explore',
    route: '/tools',
    description: '高频顺手的零后端小工具与公私双层快捷书签/共享宝藏库。',
  },
  {
    id: 'studio',
    name: '项目档案',
    enName: 'PROJECTS',
    subtitle: '个人作品与折腾记录',
    line: 'explore',
    route: '/studio',
    description: '个人网站、开源尝试与各类动手项目的文字与成果档案。',
  },
];

export const STATION_MAP: Record<StationId, StationMeta> = Object.fromEntries(
  STATIONS.map((s) => [s.id, s]),
) as Record<StationId, StationMeta>;
