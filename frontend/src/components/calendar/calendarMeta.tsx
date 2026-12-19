import {
  BookOpen,
  Cake,
  Camera,
  Code2,
  Coffee,
  Flag,
  Gamepad2,
  Heart,
  Music,
  Plane,
  Sparkles,
  Star,
} from 'lucide-react';
import type { CalendarColorKey, CalendarIconKey, CalendarKind } from '@/types/api';

export const CALENDAR_COLORS: {
  key: Exclude<CalendarColorKey, ''>;
  label: string;
  dot: string;
  pill: string;
  ring: string;
}[] = [
  { key: 'amber', label: '晨光橙', dot: 'bg-amber-500', pill: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30', ring: 'ring-amber-400' },
  { key: 'mint', label: '薄荷绿', dot: 'bg-emerald-500', pill: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30', ring: 'ring-emerald-400' },
  { key: 'sky', label: '晴空蓝', dot: 'bg-sky-500', pill: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30', ring: 'ring-sky-400' },
  { key: 'violet', label: '淡紫雾', dot: 'bg-violet-500', pill: 'bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30', ring: 'ring-violet-400' },
  { key: 'rose', label: '玫瑰粉', dot: 'bg-rose-500', pill: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30', ring: 'ring-rose-400' },
  { key: 'slate', label: '石墨灰', dot: 'bg-slate-500', pill: 'bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30', ring: 'ring-slate-400' },
];

export const CALENDAR_COLOR_MAP = Object.fromEntries(
  CALENDAR_COLORS.map((c) => [c.key, c]),
) as Record<Exclude<CalendarColorKey, ''>, (typeof CALENDAR_COLORS)[number]>;

export const CALENDAR_STICKERS: {
  key: Exclude<CalendarIconKey, ''>;
  label: string;
  icon: typeof Star;
}[] = [
  { key: 'star', label: '星星', icon: Star },
  { key: 'flag', label: '节点', icon: Flag },
  { key: 'coffee', label: '日常', icon: Coffee },
  { key: 'heart', label: '纪念', icon: Heart },
  { key: 'cake', label: '生日', icon: Cake },
  { key: 'camera', label: '拍照', icon: Camera },
  { key: 'sparkles', label: '灵感', icon: Sparkles },
  { key: 'book', label: '阅读', icon: BookOpen },
  { key: 'music', label: '音乐', icon: Music },
  { key: 'gamepad', label: '游戏', icon: Gamepad2 },
  { key: 'plane', label: '出行', icon: Plane },
  { key: 'code', label: '折腾', icon: Code2 },
];

const STICKER_MAP = Object.fromEntries(
  CALENDAR_STICKERS.map((s) => [s.key, s]),
) as Record<Exclude<CalendarIconKey, ''>, (typeof CALENDAR_STICKERS)[number]>;

export const CALENDAR_KINDS: {
  key: CalendarKind;
  label: string;
  checkable: boolean;
  defaultColor: Exclude<CalendarColorKey, ''>;
}[] = [
  { key: 'event', label: '事件', checkable: false, defaultColor: 'sky' },
  { key: 'study', label: '计划', checkable: true, defaultColor: 'mint' },
  { key: 'life', label: '生活', checkable: true, defaultColor: 'amber' },
  { key: 'mood', label: '心情', checkable: false, defaultColor: 'violet' },
  { key: 'anniversary', label: '纪念日', checkable: false, defaultColor: 'rose' },
  { key: 'milestone', label: '里程碑', checkable: false, defaultColor: 'amber' },
  { key: 'project', label: '项目', checkable: true, defaultColor: 'mint' },
  { key: 'course', label: 'DDL', checkable: true, defaultColor: 'rose' },
];

export const CALENDAR_KIND_MAP = Object.fromEntries(
  CALENDAR_KINDS.map((k) => [k.key, k]),
) as Record<CalendarKind, (typeof CALENDAR_KINDS)[number]>;

export function CalendarSticker({
  iconKey,
  className = 'w-3.5 h-3.5',
}: {
  iconKey?: CalendarIconKey | null;
  className?: string;
}) {
  if (!iconKey || !(iconKey in STICKER_MAP)) return null;
  const Icon = STICKER_MAP[iconKey as Exclude<CalendarIconKey, ''>].icon;
  return <Icon className={className} />;
}

export function getColorMeta(colorKey?: CalendarColorKey | null, kind?: CalendarKind) {
  if (colorKey && colorKey in CALENDAR_COLOR_MAP) {
    return CALENDAR_COLOR_MAP[colorKey as Exclude<CalendarColorKey, ''>];
  }
  const fallback = kind ? CALENDAR_KIND_MAP[kind]?.defaultColor ?? 'mint' : 'mint';
  return CALENDAR_COLOR_MAP[fallback];
}
