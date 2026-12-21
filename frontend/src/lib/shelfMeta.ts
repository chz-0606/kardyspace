import type { PublicShelfItem, ShelfAccent, ShelfCategory, ShelfStatus, Visibility } from '@/types/api';

export type ArchiveCategoryKey = 'all' | ShelfCategory;
export type ShelfEntry = PublicShelfItem & { visibility?: Visibility };

export interface ArchiveCategoryMeta {
  key: ArchiveCategoryKey;
  label: string;
  enLabel: string;
}

export const ARCHIVE_CATEGORIES: ArchiveCategoryMeta[] = [
  { key: 'all', label: '全部', enLabel: 'ALL' },
  { key: 'movie', label: '电影', enLabel: 'FILM' },
  { key: 'anime', label: '番剧', enLabel: 'ANIME' },
  { key: 'book', label: '书籍', enLabel: 'BOOKS' },
  { key: 'game', label: '游戏', enLabel: 'GAMES' },
  { key: 'music', label: '音乐', enLabel: 'MUSIC' },
  { key: 'other', label: '其他', enLabel: 'OTHER' },
];

export const SHELF_STATUSES: { key: 'all' | ShelfStatus; label: string }[] = [
  { key: 'all', label: '全部状态' },
  { key: 'favorite', label: '强推私藏' },
  { key: 'doing', label: '正在看 / 玩' },
  { key: 'done', label: '已完成' },
  { key: 'wishlist', label: '想看 / 想玩' },
];

export const SHELF_CAT_LABEL: Record<ShelfCategory, string> = {
  movie: '电影',
  anime: '番剧',
  book: '书籍',
  game: '游戏',
  music: '音乐',
  other: '其他',
};

export const SHELF_STATUS_LABEL: Record<ShelfStatus, string> = {
  favorite: '强推私藏',
  doing: '正在看 / 玩',
  done: '已完成',
  wishlist: '想看 / 想玩',
};

/**
 * 低饱和策展点缀色（保留原有 6 种 accent_color 键值，用于无图收藏牌与全屏背景流光兜底）
 */
export interface MutedSwatch {
  key: Exclude<ShelfAccent, ''>;
  label: string;
  /** 标线与克制点缀色 */
  ink: string;
  /** 表单圆点色 */
  dot: string;
  /** 无图背景流光主色 */
  glowA: string;
  /** 无图背景流光辅色 */
  glowB: string;
}

export const SHELF_ACCENTS: MutedSwatch[] = [
  {
    key: 'sky',
    label: '海雾蓝',
    ink: '#0284c7',
    dot: '#38bdf8',
    glowA: 'rgba(56, 189, 248, 0.42)',
    glowB: 'rgba(14, 116, 144, 0.34)',
  },
  {
    key: 'mint',
    label: '青碧绿',
    ink: '#0b7a6c',
    dot: '#2dd4bf',
    glowA: 'rgba(45, 212, 191, 0.40)',
    glowB: 'rgba(14, 165, 233, 0.30)',
  },
  {
    key: 'peach',
    label: '落日琥珀',
    ink: '#c8501a',
    dot: '#fb923c',
    glowA: 'rgba(251, 146, 60, 0.42)',
    glowB: 'rgba(245, 158, 11, 0.32)',
  },
  {
    key: 'violet',
    label: '暮色烟紫',
    ink: '#6d4ec2',
    dot: '#a78bfa',
    glowA: 'rgba(167, 139, 250, 0.40)',
    glowB: 'rgba(99, 102, 241, 0.32)',
  },
  {
    key: 'rose',
    label: '绯红胶片',
    ink: '#be3b57',
    dot: '#fb7185',
    glowA: 'rgba(251, 113, 133, 0.40)',
    glowB: 'rgba(244, 114, 182, 0.28)',
  },
  {
    key: 'ink',
    label: '石墨暗房',
    ink: '#3a4650',
    dot: '#64748b',
    glowA: 'rgba(100, 116, 139, 0.38)',
    glowB: 'rgba(56, 189, 248, 0.24)',
  },
];

export const SHELF_ACCENT_MAP = Object.fromEntries(SHELF_ACCENTS.map((s) => [s.key, s])) as Record<
  Exclude<ShelfAccent, ''>,
  MutedSwatch
>;

export function resolveMutedSwatch(accentColor?: string): MutedSwatch {
  if (accentColor && accentColor in SHELF_ACCENT_MAP) {
    return SHELF_ACCENT_MAP[accentColor as Exclude<ShelfAccent, ''>];
  }
  if (accentColor && /^#[0-9a-f]{3,8}$/i.test(accentColor)) {
    return {
      key: 'ink',
      label: '自定义',
      ink: accentColor,
      dot: accentColor,
      glowA: accentColor,
      glowB: 'rgba(14, 165, 233, 0.28)',
    };
  }
  return SHELF_ACCENT_MAP.mint;
}

/** 简化底部磁吸卡轨显示名，去掉过长括号副标保持单行齐整 */
export function formatDockTitle(title: string): string {
  const compact = title.replace(/[（(][^）)]*[）)]/g, '').trim();
  return compact || title;
}
