import type { StationId } from '@/config/site';
import type { EntryType, OwnerEntry } from '@/types/api';

export interface EntryTypePreset {
  type: EntryType;
  stationId: StationId;
  label: string;
  shortLabel: string;
  listBadge: string;
  destination: string;
  hint: string;
  tone: 'explore' | 'life' | 'muted';
  supportsCover: boolean;
  supportsMaturity: boolean;
}

/**
 * 全站内容类型唯一真源（方案 A：选什么类型，就唯一确定归属哪个前台板块）
 * - 彻底杜绝 station_id 与 entry_type 互相打架导致的“串台”问题
 */
export const WRITING_PRESETS: EntryTypePreset[] = [
  {
    type: 'til',
    stationId: 'library',
    label: '随手小记',
    shortLabel: '随手小记',
    listBadge: '笔记 · 小记',
    destination: '笔记页 & 首页笔记卡',
    hint: '几句话记下灵感、摘录、踩坑或小发现',
    tone: 'explore',
    supportsCover: true,
    supportsMaturity: true,
  },
  {
    type: 'note',
    stationId: 'library',
    label: '深度长文',
    shortLabel: '深度长文',
    listBadge: '笔记 · 长文',
    destination: '笔记页 & 首页笔记卡',
    hint: '带目录结构的完整笔记、攻略或长篇整理',
    tone: 'life',
    supportsCover: true,
    supportsMaturity: true,
  },
  {
    type: 'essay',
    stationId: 'river',
    label: '日常随笔',
    shortLabel: '日常随笔',
    listBadge: '随笔 · 日常',
    destination: '随笔页 & 首页生活明信片',
    hint: '生活片段、旅行游记与心情，配封面图即可翻转成明信片',
    tone: 'life',
    supportsCover: true,
    supportsMaturity: false,
  },
  {
    type: 'letter',
    stationId: 'river',
    label: '时光信封',
    shortLabel: '时光信封',
    listBadge: '随笔 · 信封',
    destination: '随笔页 & 首页时光信封',
    hint: '写给未来某天的信，到达解锁日前由后端封蜡锁住',
    tone: 'explore',
    supportsCover: true,
    supportsMaturity: false,
  },
  {
    type: 'vault',
    stationId: 'library',
    label: '私人储物间',
    shortLabel: '储物间',
    listBadge: '私人储物间',
    destination: '仅后台私密留存',
    hint: '硬锁仅自己可见，绝不出现在任何公开页面',
    tone: 'muted',
    supportsCover: false,
    supportsMaturity: false,
  },
];

const LEGACY_PROJECT_PRESET: EntryTypePreset = {
  type: 'project',
  stationId: 'studio',
  label: '项目档案（归档）',
  shortLabel: '项目档案',
  listBadge: '归档 · 项目',
  destination: '项目归档 (/studio)',
  hint: '旧版项目档案条目，可继续编辑或切换到上方 5 个常用分类',
  tone: 'muted',
  supportsCover: true,
  supportsMaturity: false,
};

const PRESET_MAP: Record<EntryType, EntryTypePreset> = {
  til: WRITING_PRESETS[0],
  note: WRITING_PRESETS[1],
  essay: WRITING_PRESETS[2],
  letter: WRITING_PRESETS[3],
  vault: WRITING_PRESETS[4],
  project: LEGACY_PROJECT_PRESET,
};

export function getEntryPreset(type: EntryType): EntryTypePreset {
  return PRESET_MAP[type] ?? WRITING_PRESETS[0];
}

export function canonicalStationForType(type: EntryType): StationId {
  return getEntryPreset(type).stationId;
}

export function getStationLabel(stationId: StationId): string {
  switch (stationId) {
    case 'library':
      return '笔记';
    case 'river':
      return '随笔';
    case 'studio':
      return '项目档案';
    default:
      return stationId;
  }
}

export function isEntryStationMismatched(entry: Pick<OwnerEntry, 'entry_type' | 'station_id'>): boolean {
  if (entry.entry_type === 'vault') return false;
  return entry.station_id !== canonicalStationForType(entry.entry_type);
}

export function parsePresetQuery(raw: string | null): EntryType | null {
  if (!raw) return null;
  const normalized = raw.trim().toLowerCase();
  if (
    normalized === 'til' ||
    normalized === 'note' ||
    normalized === 'essay' ||
    normalized === 'letter' ||
    normalized === 'vault'
  ) {
    return normalized;
  }
  return null;
}
