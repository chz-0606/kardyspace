import type { StationId } from '@/config/site';
import { diffCalendarDays, getTodayIso, toLocalDateIso } from '@/lib/date';
import type {
  AuthStateResponse,
  CalendarColorKey,
  CalendarIconKey,
  CalendarKind,
  CoverConfig,
  DropItem,
  EntryType,
  ExifPublic,
  FilmstripFrame,
  MaturityLevel,
  MediaUploadResult,
  OnThisDayItem,
  OwnerCalendarItem,
  OwnerEntry,
  OwnerPhoto,
  OwnerPhotoRoll,
  OwnerResource,
  OwnerShelfItem,
  PaginatedResponse,
  PublicDropPickup,
  PublicEntryDetail,
  PublicEntrySummary,
  PublicHomeResponse,
  PublicPhoto,
  PublicPhotoRoll,
  PublicProfile,
  PublicResource,
  PublicShelfItem,
  PublicTimelineResponse,
  SearchResultGroup,
  ShelfAccent,
  ShelfCategory,
  ShelfStatus,
  TimelineDayEvent,
  UpcomingEvent,
  Visibility,
} from '@/types/api';
import { API_BASE, ApiError, apiFetch, resolveMediaUrl, setCsrfToken } from './client';
import {
  MOCK_DROPS,
  MOCK_HOME,
  MOCK_OWNER_CALENDAR,
  MOCK_OWNER_ENTRIES,
  MOCK_PHOTOS,
  MOCK_PHOTO_ROLLS,
  MOCK_PROFILE,
  MOCK_RESOURCES,
  MOCK_SHELF,
  MOCK_TIMELINE,
} from './mockData';

/**
 * 统一数据访问层 v2（Mock 本地持久化 / 真实 FastAPI 后端双模切换）
 * - 默认 VITE_API_MODE=mock；设 VITE_API_MODE=api（不区分大小写）即直连 FastAPI 后端
 * - 所有公开查询、分页、时区归日、隐私隔离均在双模式下保持一致语义
 */
const EXPLICIT_MODE = String(import.meta.env.VITE_API_MODE ?? '').trim().toLowerCase();
if (EXPLICIT_MODE && EXPLICIT_MODE !== 'mock' && EXPLICIT_MODE !== 'api') {
  throw new Error(`无效的 VITE_API_MODE="${EXPLICIT_MODE}"，仅支持 "api" 或 "mock"`);
}
// 生产构建默认直连真实 API（防未设环境变量误进演示模式）；本地开发默认 mock 零依赖预览
export const IS_MOCK_MODE = EXPLICIT_MODE ? EXPLICIT_MODE === 'mock' : !import.meta.env.PROD;

const STORAGE_KEY = 'kardy_space_cms_v2';
const AUTH_KEY = 'kardy_mock_auth_v1';

interface MockCmsStore {
  profile: PublicProfile;
  entries: OwnerEntry[];
  rolls: OwnerPhotoRoll[];
  photos: OwnerPhoto[];
  calendar: OwnerCalendarItem[];
  resources: OwnerResource[];
  shelf: OwnerShelfItem[];
  drops: (DropItem & { file_data_url?: string })[];
}

function createInitialRolls(): OwnerPhotoRoll[] {
  return MOCK_PHOTO_ROLLS.map((r) => ({
    id: r.id,
    slug: r.slug,
    title: r.title,
    description: r.description,
    shot_date: r.shot_date,
    location: r.location,
    cover_photo_id: null,
    visibility: 'public',
    first_published_at: `${r.shot_date}T12:00:00Z`,
  }));
}

function createInitialPhotos(): OwnerPhoto[] {
  return MOCK_PHOTOS.map((p, idx) => {
    const roll = MOCK_PHOTO_ROLLS.find((r) => r.slug === p.roll_slug);
    return {
      id: p.id,
      media_id: p.id,
      title: p.series_tag || `作品 #${p.id}`,
      roll_id: roll?.id ?? null,
      sort_order: idx,
      series_tag: p.series_tag ?? '',
      back_note: p.back_note,
      shot_at: p.shot_at,
      featured_in_film: p.featured_in_film,
      visibility: 'public',
      tags: p.series_tag ? [p.series_tag] : [],
      first_published_at: p.shot_at,
      thumb_url: p.thumb_url,
      display_url: p.display_url,
      width: p.width,
      height: p.height,
      exif_public: p.exif_public,
      dominant_color: p.dominant_color,
      effective_public: true,
    };
  });
}

function buildDefaultStore(): MockCmsStore {
  return {
    profile: structuredClone(MOCK_PROFILE),
    entries: structuredClone(MOCK_OWNER_ENTRIES),
    rolls: createInitialRolls(),
    photos: createInitialPhotos(),
    calendar: structuredClone(MOCK_OWNER_CALENDAR),
    resources: structuredClone(MOCK_RESOURCES),
    shelf: structuredClone(MOCK_SHELF),
    drops: structuredClone(MOCK_DROPS),
  };
}

function normalizeCoverConfig(cover?: Partial<CoverConfig> | null): CoverConfig {
  return {
    enabled: cover?.enabled ?? true,
    show_ring: cover?.show_ring ?? false,
    show_constellations: cover?.show_constellations ?? true,
  };
}

function loadStore(): MockCmsStore {
  if (!IS_MOCK_MODE || typeof window === 'undefined') return buildDefaultStore();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return buildDefaultStore();
    const parsed = JSON.parse(raw) as Partial<MockCmsStore>;
    const defaults = buildDefaultStore();
    const mergedProfile: PublicProfile = parsed.profile
      ? {
          ...defaults.profile,
          ...parsed.profile,
          cover: normalizeCoverConfig(parsed.profile.cover),
        }
      : defaults.profile;
    return {
      profile: mergedProfile,
      entries: Array.isArray(parsed.entries) ? parsed.entries : defaults.entries,
      rolls: Array.isArray(parsed.rolls) ? parsed.rolls : defaults.rolls,
      photos: Array.isArray(parsed.photos) ? parsed.photos : defaults.photos,
      calendar: Array.isArray(parsed.calendar) ? parsed.calendar : defaults.calendar,
      resources: Array.isArray(parsed.resources) ? parsed.resources : defaults.resources,
      shelf: Array.isArray(parsed.shelf) ? parsed.shelf : defaults.shelf,
      drops: Array.isArray(parsed.drops) ? parsed.drops : defaults.drops,
    };
  } catch {
    return buildDefaultStore();
  }
}

let cachedMockStore: MockCmsStore | null = null;
const mockStore: MockCmsStore = new Proxy({} as MockCmsStore, {
  get(_target, prop) {
    if (!cachedMockStore) cachedMockStore = loadStore();
    return cachedMockStore[prop as keyof MockCmsStore];
  },
  set(_target, prop, value) {
    if (!cachedMockStore) cachedMockStore = loadStore();
    (cachedMockStore as unknown as Record<PropertyKey, unknown>)[prop] = value;
    return true;
  },
});

function persistStore(): void {
  if (!IS_MOCK_MODE || typeof window === 'undefined' || !cachedMockStore) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cachedMockStore));
  } catch {
    throw new Error('浏览器本地存储空间已满，请先清理部分本地上传大图或切到真实后端模式');
  }
}

function getMockAuth(): boolean {
  if (typeof window === 'undefined') return false;
  return window.sessionStorage.getItem(AUTH_KEY) === '1';
}

function setMockAuth(loggedIn: boolean): void {
  if (typeof window === 'undefined') return;
  if (loggedIn) window.sessionStorage.setItem(AUTH_KEY, '1');
  else window.sessionStorage.removeItem(AUTH_KEY);
}

function isEntryLocked(entry: OwnerEntry): boolean {
  if (entry.entry_type !== 'letter' || !entry.unlock_at) return false;
  return new Date(entry.unlock_at).getTime() > Date.now();
}

function toPublicEntry(entry: OwnerEntry, related: PublicEntrySummary[] = []): PublicEntryDetail {
  const locked = isEntryLocked(entry);
  return {
    id: entry.id,
    slug: entry.slug,
    station_id: entry.station_id,
    entry_type: entry.entry_type,
    title: entry.title,
    summary: locked ? '' : entry.summary,
    cover_url: locked ? null : resolveMediaUrl(entry.cover_url),
    maturity: locked ? null : entry.maturity,
    is_locked: locked,
    unlock_at: entry.unlock_at,
    occurred_at: entry.occurred_at,
    first_published_at: entry.first_published_at,
    updated_at: entry.updated_at,
    tags: locked ? [] : entry.tags,
    extra_meta: locked ? {} : entry.extra_meta,
    content_md: locked ? '' : entry.content_md,
    related,
  };
}

function isPhotoEffectivelyPublic(photo: OwnerPhoto): boolean {
  if (photo.visibility !== 'public') return false;
  if (photo.roll_id === null) return true;
  const roll = mockStore.rolls.find((r) => r.id === photo.roll_id);
  return Boolean(roll && roll.visibility === 'public');
}

function toPublicPhoto(photo: OwnerPhoto): PublicPhoto {
  const roll = mockStore.rolls.find((r) => r.id === photo.roll_id && r.visibility === 'public');
  return {
    id: photo.id,
    roll_slug: roll?.slug ?? null,
    roll_title: roll?.title ?? null,
    series_tag: photo.series_tag || null,
    thumb_url: resolveMediaUrl(photo.thumb_url),
    display_url: resolveMediaUrl(photo.display_url),
    width: photo.width ?? 900,
    height: photo.height ?? 600,
    exif_public: photo.exif_public ?? {},
    dominant_color: photo.dominant_color ?? 'neutral',
    back_note: photo.back_note,
    shot_at: photo.shot_at ?? new Date().toISOString(),
    featured_in_film: photo.featured_in_film,
  };
}

function routeForEntry(entry: Pick<OwnerEntry, 'station_id' | 'slug'>): string {
  if (entry.station_id === 'studio') return `/studio/${entry.slug}`;
  if (entry.station_id === 'river') return `/river/${entry.slug}`;
  return `/library/${entry.slug}`;
}

function projectDateToYear(planDate: string, targetYear: number): string {
  const mm = Number(planDate.slice(5, 7));
  const dd = Number(planDate.slice(8, 10));
  const isLeap = (targetYear % 4 === 0 && targetYear % 100 !== 0) || targetYear % 400 === 0;
  const safeDay = mm === 2 && dd === 29 && !isLeap ? 28 : dd;
  return `${targetYear}-${String(mm).padStart(2, '0')}-${String(safeDay).padStart(2, '0')}`;
}

function purgeExpiredMockDrops(): void {
  const nowMs = Date.now();
  const next = mockStore.drops.filter((d) => !d.expires_at || new Date(d.expires_at).getTime() > nowMs);
  if (next.length !== mockStore.drops.length) {
    mockStore.drops = next;
    try {
      persistStore();
    } catch {
      // 忽略清理写回异常
    }
  }
}

function generateMockPickupCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 20; attempt += 1) {
    let code = '';
    for (let i = 0; i < 4; i += 1) {
      code += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
    if (!mockStore.drops.some((d) => d.pickup_code === code)) return code;
  }
  return `K${Date.now().toString(36).slice(-3).toUpperCase()}`;
}

async function compressImageInBrowser(file: File): Promise<{
  dataUrl: string;
  width: number;
  height: number;
  sizeBytes: number;
}> {
  const rawUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('读取图片失败'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('解析图片失败，请上传静态 JPG / PNG / WebP'));
    el.src = rawUrl;
  });

  const maxSide = 1080;
  const ratio = Math.min(1, maxSide / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
  const width = Math.max(1, Math.round((img.naturalWidth || 900) * ratio));
  const height = Math.max(1, Math.round((img.naturalHeight || 600) * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return { dataUrl: rawUrl, width, height, sizeBytes: file.size };
  ctx.drawImage(img, 0, 0, width, height);
  const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
  return {
    dataUrl,
    width,
    height,
    sizeBytes: Math.round((dataUrl.length * 3) / 4),
  };
}

function slugify(input: string, prefix: string): string {
  const clean = input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fa5_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return clean ? `${clean}-${Date.now().toString(36).slice(-4)}` : `${prefix}-${Date.now().toString(36)}`;
}

function buildLiveMockTimeline(year: number, month: number, onDay?: string): PublicTimelineResponse {
  const realTodayIso = getTodayIso();
  const onDayIso = onDay || realTodayIso;
  const counts = new Map<string, number>();
  const monthDays: Record<string, TimelineDayEvent[]> = {};
  const publicEntryDayById = new Map<number, string>();

  const addDay = (isoDate: string, ev: TimelineDayEvent, countIt = true) => {
    const key = toLocalDateIso(isoDate);
    if (!key) return;
    if (Number(key.slice(0, 4)) !== year) return;
    if (countIt) counts.set(key, (counts.get(key) ?? 0) + 1);
    if (Number(key.slice(5, 7)) === month) {
      if (!monthDays[key]) monthDays[key] = [];
      monthDays[key].push(ev);
    }
  };

  // 1. 公开文章与已解锁信封（未解锁信封不计入公开足迹，与后端一致）
  for (const e of mockStore.entries) {
    if (e.visibility !== 'public' || e.publish_status !== 'published' || e.entry_type === 'vault' || isEntryLocked(e)) continue;
    const day = toLocalDateIso(e.occurred_at);
    publicEntryDayById.set(e.id, day);
    addDay(day, {
      kind: 'entry',
      title: e.title,
      summary: e.summary || '公开记录',
      route: routeForEntry(e),
      badge: e.entry_type === 'til' ? 'TIL' : e.station_id === 'studio' ? '项目' : e.station_id === 'river' ? '随笔' : '笔记',
    });
  }

  // 2. 公开照片（仅计算有效公开照片，私密胶卷内的照片绝不泄漏）
  for (const p of mockStore.photos) {
    if (!isPhotoEffectivelyPublic(p)) continue;
    const day = toLocalDateIso(p.shot_at ?? '2026-12-15');
    addDay(day, {
      kind: 'photo',
      title: p.series_tag || p.title || '光影切片',
      summary: p.back_note || '相机定格的瞬间',
      route: `/darkroom?photo=${p.id}`,
      badge: '摄影',
      icon_key: 'camera',
      color_key: 'amber',
    });
  }

  // 3. 公开日历投影（严格要求 public_title 非空，绝不回退私人 title；支持年度纪念日投影）
  const upcoming: UpcomingEvent[] = [];
  for (const c of mockStore.calendar) {
    const pubTitle = (c.public_title ?? '').trim();
    if (c.visibility !== 'public' || !pubTitle) continue;

    const projectedDate = c.repeat_rule === 'yearly' ? projectDateToYear(c.plan_date, year) : c.plan_date.slice(0, 10);
    const sameDayAsOutput =
      c.output_entry_id !== null && publicEntryDayById.get(c.output_entry_id) === projectedDate;
    addDay(
      projectedDate,
      {
        kind: c.kind === 'anniversary' ? 'anniversary' : 'milestone',
        title: pubTitle,
        summary: (c.public_summary ?? '').trim() || (c.kind === 'anniversary' ? '公开纪念日' : '公开节点'),
        route: '/timeline',
        badge: c.kind === 'anniversary' ? '纪念日' : c.is_done ? '已完成' : '节点',
        color_key: c.color_key,
        icon_key: c.icon_key,
      },
      !sameDayAsOutput,
    );

    if (c.public_countdown) {
      let targetDate = c.plan_date.slice(0, 10);
      if (c.repeat_rule === 'yearly') {
        const curYear = Number(realTodayIso.slice(0, 4));
        const thisYearDate = projectDateToYear(targetDate, curYear);
        targetDate = diffCalendarDays(realTodayIso, thisYearDate) >= 0 ? thisYearDate : projectDateToYear(targetDate, curYear + 1);
      }
      const daysLeft = diffCalendarDays(realTodayIso, targetDate);
      if (daysLeft >= 0 && daysLeft <= 365) {
        upcoming.push({
          id: c.id,
          date: targetDate,
          title: pubTitle,
          summary: (c.public_summary ?? '').trim(),
          kind: c.kind,
          icon_key: c.icon_key || (c.kind === 'anniversary' ? 'star' : 'flag'),
          color_key: c.color_key || 'amber',
          days_left: daysLeft,
        });
      }
    }
  }
  upcoming.sort((a, b) => a.days_left - b.days_left);

  // 4. 往年今日（严格查往年同月同日的公开照片/文章）
  const onThisDay: OnThisDayItem[] = [];
  const targetMmDd = onDayIso.slice(5, 10);
  const targetYear = Number(onDayIso.slice(0, 4));
  for (const e of mockStore.entries) {
    if (e.visibility !== 'public' || e.publish_status !== 'published' || e.entry_type === 'vault' || isEntryLocked(e)) continue;
    const d = toLocalDateIso(e.occurred_at);
    if (d.slice(5, 10) === targetMmDd && Number(d.slice(0, 4)) < targetYear) {
      onThisDay.push({
        year: Number(d.slice(0, 4)),
        date: d,
        kind: 'entry',
        title: e.title,
        summary: e.summary,
        route: routeForEntry(e),
        thumb_url: e.cover_url,
      });
    }
  }
  for (const p of mockStore.photos) {
    if (!isPhotoEffectivelyPublic(p)) continue;
    const d = toLocalDateIso(p.shot_at ?? '');
    if (d.slice(5, 10) === targetMmDd && Number(d.slice(0, 4)) < targetYear) {
      onThisDay.push({
        year: Number(d.slice(0, 4)),
        date: d,
        kind: 'photo',
        title: p.series_tag || p.title || '旧日切片',
        summary: p.back_note,
        route: `/darkroom?photo=${p.id}`,
        thumb_url: p.thumb_url,
      });
    }
  }

  // 5. 合并基础演示热力图（仅 2026 年补底）
  if (year === 2026) {
    for (const h of MOCK_TIMELINE.heatmap) {
      if (h.count > 0 && !counts.has(h.date)) counts.set(h.date, h.count);
    }
  }
  const heatmap = Array.from(counts.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, count]) => ({ date, count }));

  // 6. 精选时间胶片（仅当前查询年份的有效公开照片与已解锁公开文章，与后端一致）
  const filmstrip: FilmstripFrame[] = [];
  for (const p of mockStore.photos) {
    if (!isPhotoEffectivelyPublic(p) || !p.featured_in_film) continue;
    const pDay = toLocalDateIso(p.shot_at ?? '2026-12-15');
    if (Number(pDay.slice(0, 4)) !== year) continue;
    const exif = p.exif_public;
    const exifShort = [exif?.focal_length, exif?.aperture, exif?.shutter, exif?.iso ? `ISO ${exif.iso}` : '']
      .filter(Boolean)
      .join(' · ');
    filmstrip.push({
      id: `photo-${p.id}`,
      kind: 'photo',
      date: pDay,
      station_id: 'darkroom',
      title: p.series_tag || p.title || '光影切片',
      caption: p.back_note || '相机定格的瞬间。',
      image_url: p.display_url,
      route: `/darkroom?photo=${p.id}`,
      exif_short: exifShort || undefined,
    });
  }
  for (const e of mockStore.entries) {
    if (e.visibility !== 'public' || e.publish_status !== 'published' || !e.featured_in_film || isEntryLocked(e)) continue;
    const eDay = toLocalDateIso(e.occurred_at);
    if (Number(eDay.slice(0, 4)) !== year) continue;
    filmstrip.push({
      id: `entry-${e.id}`,
      kind: 'entry',
      date: eDay,
      station_id: e.station_id,
      title: e.title,
      caption: e.summary,
      image_url: e.cover_url,
      route: routeForEntry(e),
    });
  }

  return {
    heatmap,
    month_days: monthDays,
    upcoming: upcoming.slice(0, 6),
    on_this_day: onThisDay.slice(0, 6),
    filmstrip: filmstrip.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8),
  };
}

export interface SaveEntryInput {
  id?: number;
  title: string;
  station_id: StationId;
  entry_type: EntryType;
  summary: string;
  content_md: string;
  draft_content_md?: string | null;
  cover_media_id?: number | null;
  media_ids?: number[];
  maturity?: MaturityLevel;
  visibility: Visibility;
  publish_status: 'draft' | 'published';
  tags?: string[];
  unlock_at?: string | null;
  featured_in_film?: boolean;
  is_pinned?: boolean;
  expected_version?: number;
  /** 仅暂存修改到 draft_content_md，不改变已发布线上正文与状态 */
  stage_draft_only?: boolean;
}

export interface CreateRollInput {
  title: string;
  description?: string;
  shot_date?: string | null;
  location?: string;
  cover_photo_id?: number | null;
  visibility: Visibility;
}

export interface CreatePhotoInput {
  media_id: number;
  title?: string;
  roll_id: number | null;
  series_tag: string;
  back_note: string;
  featured_in_film: boolean;
  visibility: Visibility;
  tags?: string[];
  mock_preview?: {
    thumb_url: string;
    display_url: string;
    width: number;
    height: number;
    exif_public: ExifPublic;
    dominant_color: 'warm' | 'blue' | 'green' | 'mono' | 'neutral';
  };
}

export interface SaveResourceInput {
  name: string;
  url: string;
  category: string;
  my_take: string;
  tips: string;
  status: PublicResource['status'];
  visibility: Visibility;
  is_pinned?: boolean;
  icon_key?: string;
}

export interface SaveShelfInput {
  title: string;
  category: ShelfCategory;
  creator: string;
  status: ShelfStatus;
  rating: number;
  comment: string;
  cover_url?: string;
  cover_media_id?: number | null;
  accent_color?: ShelfAccent;
  visibility: Visibility;
  occurred_at?: string;
}

export interface SaveCalendarInput {
  title: string;
  kind: CalendarKind;
  plan_date: string;
  due_date?: string | null;
  is_done?: boolean;
  visibility: Visibility;
  public_title?: string;
  public_summary?: string;
  source_entry_id?: number | null;
  note?: string;
  color_key?: CalendarColorKey;
  icon_key?: CalendarIconKey;
  repeat_rule?: 'none' | 'yearly';
  is_pinned?: boolean;
  public_countdown?: boolean;
}

const mockMediaUrls = new Map<number, string>();

export const api = {
  resetMockData(): void {
    if (!IS_MOCK_MODE) return;
    cachedMockStore = buildDefaultStore();
    persistStore();
  },

  // ==================== 公开只读接口 ====================
  async getHome(signal?: AbortSignal): Promise<PublicHomeResponse> {
    if (IS_MOCK_MODE) return { ...MOCK_HOME, now: mockStore.profile.now };
    return apiFetch<PublicHomeResponse>('/api/public/home', { signal });
  },

  async getProfile(signal?: AbortSignal): Promise<PublicProfile> {
    if (IS_MOCK_MODE) return structuredClone(mockStore.profile);
    return apiFetch<PublicProfile>('/api/public/profile', { signal });
  },

  async getEntries(
    params: {
      station?: StationId;
      entry_type?: EntryType;
      tag?: string;
      page?: number;
      page_size?: number;
    } = {},
    signal?: AbortSignal,
  ): Promise<PaginatedResponse<PublicEntrySummary>> {
    const page = params.page ?? 1;
    const pageSize = params.page_size ?? 20;
    if (IS_MOCK_MODE) {
      let list = mockStore.entries
        .filter((e) => e.visibility === 'public' && e.publish_status === 'published' && e.entry_type !== 'vault')
        .map((e) => toPublicEntry(e));
      if (params.station) list = list.filter((e) => e.station_id === params.station);
      if (params.entry_type) list = list.filter((e) => e.entry_type === params.entry_type);
      if (params.tag) list = list.filter((e) => e.tags.includes(params.tag!));
      const total = list.length;
      const start = (page - 1) * pageSize;
      return { items: list.slice(start, start + pageSize), total, page, page_size: pageSize };
    }
    const q = new URLSearchParams();
    if (params.station) q.set('station', params.station);
    if (params.entry_type) q.set('entry_type', params.entry_type);
    if (params.tag) q.set('tag', params.tag);
    q.set('page', String(page));
    q.set('page_size', String(pageSize));
    const res = await apiFetch<PaginatedResponse<PublicEntrySummary>>(`/api/public/entries?${q.toString()}`, { signal });
    return {
      ...res,
      items: res.items.map((item) => ({ ...item, cover_url: item.cover_url ? resolveMediaUrl(item.cover_url) : null })),
    };
  },

  async getEntryDetail(slug: string, signal?: AbortSignal): Promise<PublicEntryDetail | null> {
    if (IS_MOCK_MODE) {
      const found = mockStore.entries.find(
        (e) => e.slug === slug && e.visibility === 'public' && e.publish_status === 'published' && e.entry_type !== 'vault',
      );
      if (!found) return null;
      const related = mockStore.entries
        .filter(
          (e) =>
            e.slug !== slug &&
            e.visibility === 'public' &&
            e.publish_status === 'published' &&
            e.entry_type !== 'vault' &&
            !isEntryLocked(e),
        )
        .slice(0, 2)
        .map((e) => toPublicEntry(e));
      return toPublicEntry(found, related);
    }
    const detail = await apiFetch<PublicEntryDetail>(`/api/public/entries/${encodeURIComponent(slug)}`, { signal });
    return {
      ...detail,
      cover_url: detail.cover_url ? resolveMediaUrl(detail.cover_url) : null,
    };
  },

  async getPhotoRolls(signal?: AbortSignal): Promise<PublicPhotoRoll[]> {
    if (IS_MOCK_MODE) {
      return mockStore.rolls
        .filter((r) => r.visibility === 'public')
        .map((r) => {
          const rollPhotos = mockStore.photos.filter((p) => p.roll_id === r.id && isPhotoEffectivelyPublic(p));
          const cover = rollPhotos.find((p) => p.id === r.cover_photo_id) ?? rollPhotos[0];
          return {
            id: r.id,
            slug: r.slug,
            title: r.title,
            description: r.description,
            shot_date: r.shot_date ?? getTodayIso(),
            location: r.location,
            cover_thumb_url: cover?.thumb_url ?? null,
            photo_count: rollPhotos.length,
          };
        });
    }
    const list = await apiFetch<PublicPhotoRoll[]>('/api/public/photo-rolls', { signal });
    return list.map((r) => ({ ...r, cover_thumb_url: r.cover_thumb_url ? resolveMediaUrl(r.cover_thumb_url) : null }));
  },

  async getPhotos(
    params: {
      roll_slug?: string;
      color?: string;
      focal?: string;
      series?: string;
      page?: number;
      page_size?: number;
    } = {},
    signal?: AbortSignal,
  ): Promise<PaginatedResponse<PublicPhoto>> {
    const page = params.page ?? 1;
    const pageSize = params.page_size ?? 24;
    if (IS_MOCK_MODE) {
      let list = mockStore.photos.filter(isPhotoEffectivelyPublic).map(toPublicPhoto);
      if (params.roll_slug) list = list.filter((p) => p.roll_slug === params.roll_slug);
      if (params.color && params.color !== 'all') list = list.filter((p) => p.dominant_color === params.color);
      if (params.focal && params.focal !== 'all') list = list.filter((p) => p.exif_public.focal_length === params.focal);
      if (params.series && params.series !== 'all') list = list.filter((p) => p.series_tag === params.series);
      const total = list.length;
      const start = (page - 1) * pageSize;
      return { items: list.slice(start, start + pageSize), total, page, page_size: pageSize };
    }
    const q = new URLSearchParams();
    if (params.roll_slug) q.set('roll_slug', params.roll_slug);
    if (params.color && params.color !== 'all') q.set('color', params.color);
    if (params.focal && params.focal !== 'all') q.set('focal', params.focal);
    if (params.series && params.series !== 'all') q.set('series', params.series);
    q.set('page', String(page));
    q.set('page_size', String(pageSize));
    const res = await apiFetch<PaginatedResponse<PublicPhoto>>(`/api/public/photos?${q.toString()}`, { signal });
    return {
      ...res,
      items: res.items.map((p) => ({
        ...p,
        thumb_url: resolveMediaUrl(p.thumb_url),
        display_url: resolveMediaUrl(p.display_url),
      })),
    };
  },

  async getPhotoById(id: number, signal?: AbortSignal): Promise<PublicPhoto | null> {
    if (IS_MOCK_MODE) {
      const found = mockStore.photos.find((p) => p.id === id && isPhotoEffectivelyPublic(p));
      return found ? toPublicPhoto(found) : null;
    }
    const p = await apiFetch<PublicPhoto>(`/api/public/photos/${id}`, { signal });
    return {
      ...p,
      thumb_url: resolveMediaUrl(p.thumb_url),
      display_url: resolveMediaUrl(p.display_url),
    };
  },

  async getTimeline(year: number, month: number, onDay?: string, signal?: AbortSignal): Promise<PublicTimelineResponse> {
    if (IS_MOCK_MODE) return buildLiveMockTimeline(year, month, onDay);
    const q = new URLSearchParams({ year: String(year), month: String(month) });
    if (onDay) q.set('on_day', onDay);
    const res = await apiFetch<PublicTimelineResponse>(`/api/public/timeline?${q.toString()}`, { signal });
    return {
      ...res,
      upcoming: res.upcoming ?? [],
      on_this_day: (res.on_this_day ?? []).map((item) => ({
        ...item,
        thumb_url: item.thumb_url ? resolveMediaUrl(item.thumb_url) : null,
      })),
      filmstrip: (res.filmstrip ?? []).map((fr) => ({
        ...fr,
        image_url: fr.image_url ? resolveMediaUrl(fr.image_url) : null,
      })),
    };
  },

  async getResources(category?: string, signal?: AbortSignal): Promise<PublicResource[]> {
    if (IS_MOCK_MODE) {
      const publicList = mockStore.resources.filter((r) => r.visibility === 'public');
      if (!category || category === 'all') return publicList;
      return publicList.filter((r) => r.category === category);
    }
    const q = category && category !== 'all' ? `?category=${encodeURIComponent(category)}` : '';
    return apiFetch<PublicResource[]>(`/api/public/resources${q}`, { signal });
  },

  async getShelf(
    params: { category?: string; status?: string } = {},
    signal?: AbortSignal,
  ): Promise<PublicShelfItem[]> {
    if (IS_MOCK_MODE) {
      let list = mockStore.shelf.filter((s) => s.visibility === 'public');
      if (params.category && params.category !== 'all') list = list.filter((s) => s.category === params.category);
      if (params.status && params.status !== 'all') list = list.filter((s) => s.status === params.status);
      return structuredClone(list);
    }
    const q = new URLSearchParams();
    if (params.category && params.category !== 'all') q.set('category', params.category);
    if (params.status && params.status !== 'all') q.set('status', params.status);
    const suffix = q.toString() ? `?${q.toString()}` : '';
    const list = await apiFetch<PublicShelfItem[]>(`/api/public/shelf${suffix}`, { signal });
    return list.map((s) => ({ ...s, cover_url: s.cover_url ? resolveMediaUrl(s.cover_url) : '' }));
  },

  async pickupDrop(code: string): Promise<PublicDropPickup> {
    const clean = code.trim().toUpperCase();
    if (!clean) throw new Error('请输入 4 位提取码');
    if (IS_MOCK_MODE) {
      purgeExpiredMockDrops();
      const found = mockStore.drops.find((d) => d.pickup_code === clean);
      if (!found) throw new Error('提取码无效或已过期');
      const result: PublicDropPickup = {
        id: found.id,
        kind: found.kind,
        title: found.title,
        content_text: found.content_text,
        file_name: found.file_name,
        mime_type: found.mime_type,
        size_bytes: found.size_bytes,
        expires_at: found.expires_at,
        burn_after_read: found.burn_after_read,
        download_url: found.kind === 'file' ? found.file_data_url ?? null : null,
      };
      if (found.burn_after_read && found.kind === 'text') {
        mockStore.drops = mockStore.drops.filter((d) => d.id !== found.id);
        persistStore();
      }
      return result;
    }
    const res = await apiFetch<PublicDropPickup>(`/api/public/drops/pickup/${encodeURIComponent(clean)}`);
    return {
      ...res,
      download_url: res.download_url ? resolveMediaUrl(res.download_url) : null,
    };
  },

  async search(query: string, includeOwner: boolean, signal?: AbortSignal): Promise<SearchResultGroup> {
    const kw = query.trim().slice(0, 200);
    if (!kw) return { entries: [], rolls: [], resources: [], shelf: [] };
    const lower = kw.toLowerCase();

    if (IS_MOCK_MODE) {
      const match = (s: string) => s.toLowerCase().includes(lower);
      const entries = mockStore.entries
        .filter((e) => {
          if (!includeOwner) {
            return e.visibility === 'public' && e.publish_status === 'published' && e.entry_type !== 'vault' && !isEntryLocked(e);
          }
          return e.entry_type !== 'vault';
        })
        .filter((e) => match(e.title) || match(e.summary) || e.tags.some(match))
        .map((e) => ({
          id: e.id,
          slug: e.slug,
          title: e.title,
          station_id: e.station_id,
          entry_type: e.entry_type,
          route: routeForEntry(e),
          edit_route: `/desk/write?id=${e.id}`,
          visibility: e.visibility,
          publish_status: e.publish_status,
          summary: e.summary,
        }));
      const rolls = mockStore.rolls
        .filter((r) => (includeOwner || r.visibility === 'public') && (match(r.title) || match(r.location)))
        .map((r) => ({
          id: r.id,
          slug: r.slug,
          title: r.title,
          location: r.location,
          route: `/darkroom?roll=${r.slug}`,
          visibility: r.visibility,
        }));
      const resources = mockStore.resources
        .filter((r) => (includeOwner || r.visibility === 'public') && (match(r.name) || match(r.my_take)))
        .map((r) => ({ id: r.id, name: r.name, my_take: r.my_take, url: r.url }));
      const shelf = mockStore.shelf
        .filter((s) => (includeOwner || s.visibility === 'public') && (match(s.title) || match(s.comment) || match(s.creator)))
        .map((s) => ({ id: s.id, title: s.title, category: s.category, comment: s.comment, route: '/shelf' }));
      const vault = includeOwner
        ? mockStore.entries
            .filter((e) => e.entry_type === 'vault' && (match(e.title) || match(e.summary) || match(e.content_md)))
            .map((e) => ({ id: e.id, title: e.title, summary: e.summary, edit_route: `/desk/vault?id=${e.id}` }))
        : undefined;
      const calendar = includeOwner
        ? mockStore.calendar
            .filter((c) => match(c.title) || match(c.note) || match(c.public_title ?? ''))
            .map((c) => ({ id: c.id, title: c.title, plan_date: c.plan_date.slice(0, 10), route: '/desk/calendar' }))
        : undefined;
      const photos = includeOwner
        ? mockStore.photos
            .filter((p) => match(p.title) || match(p.back_note) || match(p.series_tag))
            .map((p) => ({ id: p.id, title: p.title || p.series_tag || `照片 #${p.id}`, series_tag: p.series_tag, route: '/desk/photos' }))
        : undefined;
      return { entries, rolls, resources, shelf, vault, calendar, photos };
    }
    const path = includeOwner
      ? `/api/owner/search?q=${encodeURIComponent(kw)}`
      : `/api/public/search?q=${encodeURIComponent(kw)}`;
    return apiFetch<SearchResultGroup>(path, { signal });
  },

  // ==================== 认证与账号安全 ====================
  async getMe(): Promise<AuthStateResponse> {
    if (IS_MOCK_MODE) {
      const authed = getMockAuth();
      return { authenticated: authed, username: authed ? 'kardy' : null, csrf_token: authed ? 'mock-csrf' : null };
    }
    const data = await apiFetch<AuthStateResponse>('/api/auth/me');
    setCsrfToken(data.csrf_token);
    return data;
  },

  async login(username: string, password: string): Promise<AuthStateResponse> {
    if (IS_MOCK_MODE) {
      if (!username.trim() || !password.trim()) {
        throw new Error('请输入账号和密码（演示模式下任意非空即可登录）');
      }
      setMockAuth(true);
      return { authenticated: true, username, csrf_token: 'mock-csrf' };
    }
    const res = await apiFetch<{ username: string; csrf_token: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
    setCsrfToken(res.csrf_token);
    return { authenticated: true, username: res.username, csrf_token: res.csrf_token };
  },

  async logout(): Promise<void> {
    if (IS_MOCK_MODE) {
      setMockAuth(false);
      return;
    }
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
      setCsrfToken(null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setCsrfToken(null);
        return;
      }
      throw err;
    }
  },

  async logoutAll(): Promise<void> {
    if (IS_MOCK_MODE) {
      setMockAuth(false);
      return;
    }
    try {
      await apiFetch('/api/auth/logout-all', { method: 'POST' });
      setCsrfToken(null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setCsrfToken(null);
        return;
      }
      throw err;
    }
  },

  async changePassword(old_password: string, new_password: string): Promise<void> {
    if (new_password.length < 6) throw new Error('新密码长度至少为 6 位');
    if (IS_MOCK_MODE) return;
    await apiFetch('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ old_password, new_password }),
    });
  },

  // ==================== 站主 CRUD：内容条目 ====================
  async getOwnerEntries(): Promise<OwnerEntry[]> {
    if (IS_MOCK_MODE) return structuredClone(mockStore.entries);
    const data = await apiFetch<PaginatedResponse<OwnerEntry> | OwnerEntry[]>('/api/owner/entries');
    const items = Array.isArray(data) ? data : data.items;
    return items.map((e) => ({ ...e, cover_url: e.cover_url ? resolveMediaUrl(e.cover_url) : null }));
  },

  async saveOwnerEntry(payload: SaveEntryInput): Promise<OwnerEntry> {
    const safeVisibility: Visibility = payload.entry_type === 'vault' ? 'private' : payload.visibility;
    const cleanTags = (payload.tags ?? []).map((t) => t.trim()).filter(Boolean);
    // 东八区日期：纯 YYYY-MM-DD 转为当天东八区 00:00:00+08:00，避免 UTC 提前 8 小时拆封
    const unlockIso =
      payload.entry_type === 'letter' && payload.unlock_at
        ? /^\d{4}-\d{2}-\d{2}$/.test(payload.unlock_at)
          ? `${payload.unlock_at}T00:00:00+08:00`
          : payload.unlock_at
        : null;

    if (IS_MOCK_MODE) {
      const nowIso = new Date().toISOString();
      if (payload.id) {
        const existing = mockStore.entries.find((i) => i.id === payload.id);
        if (!existing) throw new Error('记录不存在');
        if (payload.expected_version !== undefined && existing.version !== payload.expected_version) {
          throw new Error('版本冲突（409），请刷新后重试');
        }
        const nextCoverId =
          payload.cover_media_id !== undefined ? payload.cover_media_id : (existing.cover_media_id ?? null);
        const nextCoverUrl =
          payload.cover_media_id === null
            ? null
            : payload.cover_media_id !== undefined
              ? (mockMediaUrls.get(payload.cover_media_id) ?? existing.cover_url)
              : existing.cover_url;
        const updated: OwnerEntry = payload.stage_draft_only
          ? {
              ...existing,
              draft_content_md: payload.draft_content_md ?? payload.content_md,
              version: existing.version + 1,
              updated_at: nowIso,
            }
          : {
              ...existing,
              title: payload.title,
              station_id: payload.station_id,
              entry_type: payload.entry_type,
              summary: payload.summary,
              content_md: payload.content_md,
              draft_content_md:
                payload.draft_content_md !== undefined ? payload.draft_content_md : existing.draft_content_md,
              cover_media_id: nextCoverId,
              cover_url: nextCoverUrl,
              media_ids: payload.media_ids ?? existing.media_ids ?? [],
              maturity: payload.maturity ?? existing.maturity ?? 'seed',
              visibility: safeVisibility,
              publish_status: payload.publish_status,
              tags: cleanTags,
              unlock_at: unlockIso,
              is_locked: payload.entry_type === 'letter' && Boolean(unlockIso && new Date(unlockIso).getTime() > Date.now()),
              featured_in_film: payload.featured_in_film ?? existing.featured_in_film,
              is_pinned: payload.is_pinned ?? existing.is_pinned,
              first_published_at:
                existing.first_published_at ??
                (payload.publish_status === 'published' && safeVisibility === 'public' ? nowIso : null),
              version: existing.version + 1,
              updated_at: nowIso,
            };
        mockStore.entries = mockStore.entries.map((item) => (item.id === payload.id ? updated : item));
        persistStore();
        return structuredClone(updated);
      }

      const created: OwnerEntry = {
        id: Date.now(),
        slug: slugify(payload.title, payload.entry_type),
        station_id: payload.station_id,
        entry_type: payload.entry_type,
        title: payload.title,
        summary: payload.summary,
        content_md: payload.content_md,
        cover_url: payload.cover_media_id ? (mockMediaUrls.get(payload.cover_media_id) ?? null) : null,
        cover_media_id: payload.cover_media_id ?? null,
        media_ids: payload.media_ids ?? [],
        maturity: payload.maturity ?? 'seed',
        is_locked: payload.entry_type === 'letter' && Boolean(unlockIso && new Date(unlockIso).getTime() > Date.now()),
        unlock_at: unlockIso,
        occurred_at: getTodayIso(),
        first_published_at: payload.publish_status === 'published' && safeVisibility === 'public' ? nowIso : null,
        updated_at: nowIso,
        tags: cleanTags,
        extra_meta: {},
        related: [],
        visibility: safeVisibility,
        publish_status: payload.publish_status,
        draft_content_md: null,
        version: 1,
        featured_in_film: Boolean(payload.featured_in_film),
        is_pinned: Boolean(payload.is_pinned),
      };
      mockStore.entries = [created, ...mockStore.entries];
      persistStore();
      return structuredClone(created);
    }

    if (payload.id && payload.stage_draft_only) {
      const staged = await apiFetch<OwnerEntry>(`/api/owner/entries/${payload.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          draft_content_md: payload.draft_content_md ?? payload.content_md,
          expected_version: payload.expected_version ?? 1,
        }),
      });
      return { ...staged, cover_url: staged.cover_url ? resolveMediaUrl(staged.cover_url) : null };
    }

    const baseBody: Record<string, unknown> = {
      title: payload.title,
      station_id: payload.station_id,
      entry_type: payload.entry_type,
      summary: payload.summary,
      content_md: payload.content_md,
      maturity: payload.maturity ?? 'seed',
      visibility: safeVisibility,
      publish_status: payload.publish_status,
      tags: cleanTags,
      unlock_at: unlockIso,
      featured_in_film: Boolean(payload.featured_in_film),
    };
    if (payload.draft_content_md !== undefined) baseBody.draft_content_md = payload.draft_content_md;
    if (payload.is_pinned !== undefined) baseBody.is_pinned = payload.is_pinned;
    if (payload.cover_media_id !== undefined) baseBody.cover_media_id = payload.cover_media_id;
    if (payload.media_ids !== undefined) baseBody.media_ids = payload.media_ids;

    const saved = payload.id
      ? await apiFetch<OwnerEntry>(`/api/owner/entries/${payload.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            ...baseBody,
            expected_version: payload.expected_version ?? 1,
          }),
        })
      : await apiFetch<OwnerEntry>('/api/owner/entries', {
          method: 'POST',
          body: JSON.stringify(baseBody),
        });
    return { ...saved, cover_url: saved.cover_url ? resolveMediaUrl(saved.cover_url) : null };
  },

  async deleteOwnerEntry(id: number): Promise<void> {
    if (IS_MOCK_MODE) {
      mockStore.entries = mockStore.entries.filter((e) => e.id !== id);
      persistStore();
      return;
    }
    await apiFetch(`/api/owner/entries/${id}`, { method: 'DELETE' });
  },

  // ==================== 站主 CRUD：摄影胶卷与照片 ====================
  async getOwnerPhotoRolls(): Promise<OwnerPhotoRoll[]> {
    if (IS_MOCK_MODE) return structuredClone(mockStore.rolls);
    return apiFetch<OwnerPhotoRoll[]>('/api/owner/photo-rolls');
  },

  async createOwnerPhotoRoll(data: CreateRollInput): Promise<OwnerPhotoRoll> {
    if (IS_MOCK_MODE) {
      const created: OwnerPhotoRoll = {
        id: Date.now(),
        slug: slugify(data.title, 'roll'),
        title: data.title,
        description: data.description ?? '',
        shot_date: data.shot_date || getTodayIso(),
        location: data.location ?? '',
        cover_photo_id: data.cover_photo_id ?? null,
        visibility: data.visibility,
        first_published_at: data.visibility === 'public' ? new Date().toISOString() : null,
      };
      mockStore.rolls = [created, ...mockStore.rolls];
      persistStore();
      return structuredClone(created);
    }
    return apiFetch<OwnerPhotoRoll>('/api/owner/photo-rolls', {
      method: 'POST',
      body: JSON.stringify({
        title: data.title,
        description: data.description ?? '',
        shot_date: data.shot_date || null,
        location: data.location ?? '',
        cover_photo_id: data.cover_photo_id ?? null,
        visibility: data.visibility,
      }),
    });
  },

  async updateOwnerPhotoRoll(id: number, patch: Partial<CreateRollInput>): Promise<OwnerPhotoRoll> {
    if (IS_MOCK_MODE) {
      mockStore.rolls = mockStore.rolls.map((r) => (r.id === id ? { ...r, ...patch } : r));
      persistStore();
      return structuredClone(mockStore.rolls.find((r) => r.id === id)!);
    }
    return apiFetch<OwnerPhotoRoll>(`/api/owner/photo-rolls/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },

  async deleteOwnerPhotoRoll(id: number): Promise<void> {
    if (IS_MOCK_MODE) {
      if (mockStore.photos.some((p) => p.roll_id === id)) {
        throw new Error('该胶卷下仍有照片，请先移动或删除卷内照片后再删除胶卷');
      }
      mockStore.rolls = mockStore.rolls.filter((r) => r.id !== id);
      persistStore();
      return;
    }
    await apiFetch(`/api/owner/photo-rolls/${id}`, { method: 'DELETE' });
  },

  async getOwnerPhotos(): Promise<OwnerPhoto[]> {
    if (IS_MOCK_MODE) {
      return mockStore.photos.map((p) => ({
        ...structuredClone(p),
        effective_public: isPhotoEffectivelyPublic(p),
      }));
    }
    const list = await apiFetch<OwnerPhoto[]>('/api/owner/photos');
    return list.map((p) => ({
      ...p,
      thumb_url: resolveMediaUrl(p.thumb_url),
      display_url: resolveMediaUrl(p.display_url),
    }));
  },

  async uploadMedia(
    file: File,
    visibility: Visibility,
    usageType: 'photo' | 'attachment' | 'avatar' | 'vault' = 'photo',
  ): Promise<MediaUploadResult> {
    if (file.size > 25 * 1024 * 1024) {
      throw new Error('单张图片不能超过 25 MB');
    }
    if (IS_MOCK_MODE) {
      const { dataUrl, width, height, sizeBytes } = await compressImageInBrowser(file);
      const id = Date.now() + Math.floor(Math.random() * 1000);
      mockMediaUrls.set(id, dataUrl);
      return {
        id,
        usage_type: usageType,
        visibility,
        mime_type: 'image/jpeg',
        size_bytes: sizeBytes,
        width,
        height,
        thumb_url: dataUrl,
        display_url: dataUrl,
        exif_public: {},
        dominant_color: 'neutral',
      };
    }
    const form = new FormData();
    form.append('file', file);
    form.append('usage_type', usageType);
    form.append('visibility', visibility);
    const res = await apiFetch<MediaUploadResult>('/api/owner/media/upload', {
      method: 'POST',
      body: form,
    });
    return {
      ...res,
      thumb_url: resolveMediaUrl(res.thumb_url),
      display_url: resolveMediaUrl(res.display_url),
      public_display_url: res.public_display_url ? resolveMediaUrl(res.public_display_url) : null,
    };
  },

  async createOwnerPhoto(data: CreatePhotoInput): Promise<OwnerPhoto> {
    if (IS_MOCK_MODE) {
      const nowIso = new Date().toISOString();
      const created: OwnerPhoto = {
        id: Date.now() + Math.floor(Math.random() * 1000),
        media_id: data.media_id,
        title: data.title ?? (data.series_tag || '光影切片'),
        roll_id: data.roll_id,
        sort_order: 0,
        series_tag: data.series_tag,
        back_note: data.back_note,
        shot_at: nowIso,
        featured_in_film: data.featured_in_film,
        visibility: data.visibility,
        tags: data.tags ?? (data.series_tag ? [data.series_tag] : []),
        first_published_at: data.visibility === 'public' ? nowIso : null,
        thumb_url: data.mock_preview?.thumb_url ?? '',
        display_url: data.mock_preview?.display_url ?? '',
        width: data.mock_preview?.width ?? 900,
        height: data.mock_preview?.height ?? 600,
        exif_public: data.mock_preview?.exif_public ?? {},
        dominant_color: data.mock_preview?.dominant_color ?? 'neutral',
        effective_public: data.visibility === 'public',
      };
      mockStore.photos = [created, ...mockStore.photos];
      persistStore();
      return structuredClone(created);
    }

    const res = await apiFetch<OwnerPhoto>('/api/owner/photos', {
      method: 'POST',
      body: JSON.stringify({
        media_id: data.media_id,
        title: data.title ?? data.series_tag,
        roll_id: data.roll_id,
        series_tag: data.series_tag,
        back_note: data.back_note,
        featured_in_film: data.featured_in_film,
        visibility: data.visibility,
        tags: data.tags ?? [],
      }),
    });
    return { ...res, thumb_url: resolveMediaUrl(res.thumb_url), display_url: resolveMediaUrl(res.display_url) };
  },

  async updateOwnerPhoto(
    id: number,
    patch: Partial<{
      title: string;
      roll_id: number | null;
      series_tag: string;
      back_note: string;
      featured_in_film: boolean;
      visibility: Visibility;
      dominant_color?: 'warm' | 'blue' | 'green' | 'mono' | 'neutral';
      exif_public?: ExifPublic;
    }>,
  ): Promise<OwnerPhoto> {
    if (IS_MOCK_MODE) {
      mockStore.photos = mockStore.photos.map((p) => (p.id === id ? { ...p, ...patch } : p));
      persistStore();
      return structuredClone(mockStore.photos.find((p) => p.id === id)!);
    }
    const { dominant_color: _dc, exif_public: _ex, ...apiPatch } = patch;
    const res = await apiFetch<OwnerPhoto>(`/api/owner/photos/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(apiPatch),
    });
    return { ...res, thumb_url: resolveMediaUrl(res.thumb_url), display_url: resolveMediaUrl(res.display_url) };
  },

  async deleteOwnerPhoto(id: number): Promise<void> {
    if (IS_MOCK_MODE) {
      mockStore.photos = mockStore.photos.filter((p) => p.id !== id);
      persistStore();
      return;
    }
    await apiFetch(`/api/owner/photos/${id}`, { method: 'DELETE' });
  },

  // ==================== 站主 CRUD：日历 v2 ====================
  async getOwnerCalendar(): Promise<OwnerCalendarItem[]> {
    if (IS_MOCK_MODE) return structuredClone(mockStore.calendar);
    const data = await apiFetch<OwnerCalendarItem[] | { items: OwnerCalendarItem[] }>('/api/owner/calendar');
    return Array.isArray(data) ? data : data.items;
  },

  async createOwnerCalendarItem(item: SaveCalendarInput): Promise<OwnerCalendarItem> {
    if (item.visibility === 'public' && !(item.public_title ?? '').trim()) {
      throw new Error('开启公开投影时请独立填写「公开展示标题」，避免误公开私人事项');
    }
    if (IS_MOCK_MODE) {
      const created: OwnerCalendarItem = {
        id: Date.now() + Math.floor(Math.random() * 1000),
        title: item.title,
        kind: item.kind,
        plan_date: item.plan_date,
        due_date: item.due_date || null,
        is_done: Boolean(item.is_done),
        completed_at: item.is_done ? new Date().toISOString() : null,
        visibility: item.visibility,
        public_title: item.visibility === 'public' ? (item.public_title ?? '').trim() : '',
        public_summary: item.visibility === 'public' ? (item.public_summary ?? '').trim() : '',
        source_entry_id: item.source_entry_id ?? null,
        output_entry_id: null,
        note: item.note ?? '',
        color_key: item.color_key ?? '',
        icon_key: item.icon_key ?? '',
        repeat_rule: item.repeat_rule ?? 'none',
        is_pinned: Boolean(item.is_pinned),
        public_countdown: Boolean(item.public_countdown),
      };
      mockStore.calendar = [created, ...mockStore.calendar];
      persistStore();
      return structuredClone(created);
    }
    return apiFetch<OwnerCalendarItem>('/api/owner/calendar', {
      method: 'POST',
      body: JSON.stringify({
        title: item.title,
        kind: item.kind,
        plan_date: item.plan_date,
        due_date: item.due_date || null,
        is_done: Boolean(item.is_done),
        visibility: item.visibility,
        public_title: item.visibility === 'public' ? (item.public_title ?? '').trim() : '',
        public_summary: item.visibility === 'public' ? (item.public_summary ?? '').trim() : '',
        source_entry_id: item.source_entry_id ?? null,
        note: item.note ?? '',
        color_key: item.color_key ?? '',
        icon_key: item.icon_key ?? '',
        repeat_rule: item.repeat_rule ?? 'none',
        is_pinned: Boolean(item.is_pinned),
        public_countdown: Boolean(item.public_countdown),
      }),
    });
  },

  async updateOwnerCalendarItem(id: number, patch: Partial<SaveCalendarInput>): Promise<OwnerCalendarItem> {
    if (patch.visibility === 'public' && patch.public_title !== undefined && !patch.public_title.trim()) {
      throw new Error('开启公开投影时请独立填写「公开展示标题」');
    }
    if (IS_MOCK_MODE) {
      mockStore.calendar = mockStore.calendar.map((c) => {
        if (c.id !== id) return c;
        const nextDone = patch.is_done ?? c.is_done;
        return {
          ...c,
          ...patch,
          completed_at: nextDone ? c.completed_at ?? new Date().toISOString() : null,
        };
      });
      persistStore();
      return structuredClone(mockStore.calendar.find((c) => c.id === id)!);
    }
    return apiFetch<OwnerCalendarItem>(`/api/owner/calendar/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },

  async toggleOwnerCalendarDone(id: number, is_done: boolean): Promise<OwnerCalendarItem> {
    return api.updateOwnerCalendarItem(id, { is_done });
  },

  async deleteOwnerCalendarItem(id: number): Promise<void> {
    if (IS_MOCK_MODE) {
      mockStore.calendar = mockStore.calendar.filter((c) => c.id !== id);
      persistStore();
      return;
    }
    await apiFetch(`/api/owner/calendar/${id}`, { method: 'DELETE' });
  },

  async promoteCalendarToDraft(id: number, entryType: 'til' | 'note' = 'til'): Promise<OwnerEntry> {
    if (IS_MOCK_MODE) {
      const target = mockStore.calendar.find((c) => c.id === id);
      if (!target) throw new Error('未找到该计划');
      if (target.output_entry_id) {
        const existing = mockStore.entries.find((e) => e.id === target.output_entry_id);
        if (existing) return structuredClone(existing);
      }
      const created = await api.saveOwnerEntry({
        title: `复盘：${target.title}`,
        station_id: 'library',
        entry_type: entryType,
        summary: target.note || '由日程节点完成沉淀生成。',
        content_md: `## 完成记录\n\n原事项：${target.title}\n\n${target.note ? `> ${target.note}\n\n` : ''}## 收获与复盘\n\n待补充...`,
        visibility: 'private',
        publish_status: 'draft',
      });
      mockStore.calendar = mockStore.calendar.map((c) =>
        c.id === id ? { ...c, is_done: true, completed_at: c.completed_at ?? new Date().toISOString(), output_entry_id: created.id } : c,
      );
      persistStore();
      return created;
    }
    return apiFetch<OwnerEntry>(`/api/owner/calendar/${id}/promote-draft`, {
      method: 'POST',
      body: JSON.stringify({ entry_type: entryType }),
    });
  },

  // ==================== 站主 CRUD：公私书签与资源 ====================
  async getOwnerResources(): Promise<OwnerResource[]> {
    if (IS_MOCK_MODE) return structuredClone(mockStore.resources);
    return apiFetch<OwnerResource[]>('/api/owner/resources');
  },

  async createOwnerResource(data: SaveResourceInput): Promise<OwnerResource> {
    const cleanUrl = data.url.trim().replace(/^(https?):\/\//i, (m) => m.toLowerCase());
    if (IS_MOCK_MODE) {
      const created: OwnerResource = {
        id: Date.now(),
        ...data,
        url: cleanUrl,
        is_pinned: Boolean(data.is_pinned),
        icon_key: data.icon_key ?? '',
        created_at: new Date().toISOString(),
      };
      mockStore.resources = [created, ...mockStore.resources];
      persistStore();
      return structuredClone(created);
    }
    return apiFetch<OwnerResource>('/api/owner/resources', {
      method: 'POST',
      body: JSON.stringify({ ...data, url: cleanUrl, is_pinned: Boolean(data.is_pinned), icon_key: data.icon_key ?? '' }),
    });
  },

  async updateOwnerResource(id: number, patch: Partial<SaveResourceInput>): Promise<OwnerResource> {
    const cleanPatch = {
      ...patch,
      ...(patch.url ? { url: patch.url.trim().replace(/^(https?):\/\//i, (m) => m.toLowerCase()) } : {}),
    };
    if (IS_MOCK_MODE) {
      mockStore.resources = mockStore.resources.map((r) => (r.id === id ? { ...r, ...cleanPatch } : r));
      persistStore();
      return structuredClone(mockStore.resources.find((r) => r.id === id)!);
    }
    return apiFetch<OwnerResource>(`/api/owner/resources/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(cleanPatch),
    });
  },

  async deleteOwnerResource(id: number): Promise<void> {
    if (IS_MOCK_MODE) {
      mockStore.resources = mockStore.resources.filter((r) => r.id !== id);
      persistStore();
      return;
    }
    await apiFetch(`/api/owner/resources/${id}`, { method: 'DELETE' });
  },

  // ==================== 站主 CRUD：多元兴趣私藏架 ====================
  async getOwnerShelf(): Promise<OwnerShelfItem[]> {
    if (IS_MOCK_MODE) return structuredClone(mockStore.shelf);
    const list = await apiFetch<OwnerShelfItem[]>('/api/owner/shelf');
    return list.map((s) => ({ ...s, cover_url: s.cover_url ? resolveMediaUrl(s.cover_url) : '' }));
  },

  async createOwnerShelf(data: SaveShelfInput): Promise<OwnerShelfItem> {
    if (IS_MOCK_MODE) {
      const created: OwnerShelfItem = {
        id: Date.now() + Math.floor(Math.random() * 1000),
        title: data.title.trim(),
        category: data.category,
        creator: data.creator.trim(),
        status: data.status,
        rating: Math.max(1, Math.min(5, data.rating)),
        comment: data.comment.trim(),
        cover_url: data.cover_url?.trim() ?? '',
        cover_media_id: data.cover_media_id ?? null,
        accent_color: data.accent_color ?? 'sky',
        visibility: data.visibility,
        occurred_at: data.occurred_at || getTodayIso(),
        updated_at: new Date().toISOString(),
      };
      mockStore.shelf = [created, ...mockStore.shelf];
      persistStore();
      return structuredClone(created);
    }
    return apiFetch<OwnerShelfItem>('/api/owner/shelf', {
      method: 'POST',
      body: JSON.stringify({
        title: data.title.trim(),
        category: data.category,
        creator: data.creator.trim(),
        status: data.status,
        rating: Math.max(1, Math.min(5, data.rating)),
        comment: data.comment.trim(),
        cover_url: data.cover_url?.trim() ?? '',
        cover_media_id: data.cover_media_id ?? null,
        accent_color: data.accent_color ?? '',
        visibility: data.visibility,
        occurred_at: data.occurred_at || getTodayIso(),
      }),
    });
  },

  async updateOwnerShelf(id: number, patch: Partial<SaveShelfInput>): Promise<OwnerShelfItem> {
    if (IS_MOCK_MODE) {
      mockStore.shelf = mockStore.shelf.map((s) =>
        s.id === id ? { ...s, ...patch, updated_at: new Date().toISOString() } : s,
      );
      persistStore();
      return structuredClone(mockStore.shelf.find((s) => s.id === id)!);
    }
    return apiFetch<OwnerShelfItem>(`/api/owner/shelf/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },

  async deleteOwnerShelf(id: number): Promise<void> {
    if (IS_MOCK_MODE) {
      mockStore.shelf = mockStore.shelf.filter((s) => s.id !== id);
      persistStore();
      return;
    }
    await apiFetch(`/api/owner/shelf/${id}`, { method: 'DELETE' });
  },

  // ==================== 站主 CRUD：跨设备云中转站 ====================
  async getOwnerDrops(): Promise<DropItem[]> {
    if (IS_MOCK_MODE) {
      purgeExpiredMockDrops();
      return mockStore.drops.map((d) => ({
        ...structuredClone(d),
        download_url: d.kind === 'file' ? d.file_data_url ?? null : null,
      }));
    }
    const list = await apiFetch<DropItem[]>('/api/owner/drops');
    return list.map((d) => ({
      ...d,
      download_url: d.kind === 'file' ? `${API_BASE}/api/owner/drops/${d.id}/download` : null,
    }));
  },

  async createTextDrop(payload: {
    title?: string;
    content_text: string;
    ttl_hours: number | null;
    generate_code: boolean;
    burn_after_read: boolean;
  }): Promise<DropItem> {
    if (!payload.content_text.trim()) throw new Error('请输入要中转的文字或链接');
    if (IS_MOCK_MODE) {
      const nowMs = Date.now();
      const created: DropItem = {
        id: nowMs + Math.floor(Math.random() * 1000),
        kind: 'text',
        title: payload.title?.trim() || payload.content_text.trim().slice(0, 24),
        content_text: payload.content_text,
        file_name: '',
        mime_type: 'text/plain',
        size_bytes: new Blob([payload.content_text]).size,
        pickup_code: payload.generate_code ? generateMockPickupCode() : null,
        expires_at: payload.ttl_hours ? new Date(nowMs + payload.ttl_hours * 3600_000).toISOString() : null,
        burn_after_read: payload.burn_after_read,
        download_count: 0,
        created_at: new Date(nowMs).toISOString(),
        download_url: null,
      };
      mockStore.drops = [created, ...mockStore.drops];
      persistStore();
      return structuredClone(created);
    }
    return apiFetch<DropItem>('/api/owner/drops/text', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async createFileDrop(payload: {
    file: File;
    title?: string;
    ttl_hours: number | null;
    generate_code: boolean;
    burn_after_read: boolean;
  }): Promise<DropItem> {
    if (payload.file.size > 25 * 1024 * 1024) throw new Error('中转单文件上限为 25 MB');
    if (IS_MOCK_MODE) {
      if (payload.file.size > 3 * 1024 * 1024) {
        throw new Error('演示模式受浏览器存储空间限制，文件请小于 3 MB（切换真实后端最高支持 25 MB）');
      }
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('读取文件失败'));
        reader.readAsDataURL(payload.file);
      });
      const nowMs = Date.now();
      const created: DropItem & { file_data_url?: string } = {
        id: nowMs + Math.floor(Math.random() * 1000),
        kind: 'file',
        title: payload.title?.trim() || payload.file.name,
        content_text: '',
        file_name: payload.file.name,
        mime_type: payload.file.type || 'application/octet-stream',
        size_bytes: payload.file.size,
        pickup_code: payload.generate_code ? generateMockPickupCode() : null,
        expires_at: payload.ttl_hours ? new Date(nowMs + payload.ttl_hours * 3600_000).toISOString() : null,
        burn_after_read: payload.burn_after_read,
        download_count: 0,
        created_at: new Date(nowMs).toISOString(),
        download_url: dataUrl,
        file_data_url: dataUrl,
      };
      mockStore.drops = [created, ...mockStore.drops];
      persistStore();
      return structuredClone(created);
    }
    const form = new FormData();
    form.append('file', payload.file);
    if (payload.title?.trim()) form.append('title', payload.title.trim());
    if (payload.ttl_hours !== null) form.append('ttl_hours', String(payload.ttl_hours));
    form.append('generate_code', payload.generate_code ? 'true' : 'false');
    form.append('burn_after_read', payload.burn_after_read ? 'true' : 'false');
    const created = await apiFetch<DropItem>('/api/owner/drops/file', {
      method: 'POST',
      body: form,
    });
    return {
      ...created,
      download_url: `${API_BASE}/api/owner/drops/${created.id}/download`,
    };
  },

  async deleteOwnerDrop(id: number): Promise<void> {
    if (IS_MOCK_MODE) {
      mockStore.drops = mockStore.drops.filter((d) => d.id !== id);
      persistStore();
      return;
    }
    await apiFetch(`/api/owner/drops/${id}`, { method: 'DELETE' });
  },

  // ==================== 个人名片 & 全站数据导出 ====================
  async updateOwnerProfile(profile: PublicProfile): Promise<PublicProfile> {
    const cleanProfile: PublicProfile = {
      name: profile.name.trim() || 'Kardy',
      tagline: profile.tagline.trim(),
      bio: profile.bio.trim(),
      location: profile.location.trim(),
      links: profile.links
        .filter((l) => l.label.trim() && /^(https?:\/\/|mailto:)\S+$/i.test(l.url.trim()))
        .map((l) => ({
          label: l.label.trim(),
          handle: l.handle.trim(),
          url: l.url.trim().replace(/^(https?:|mailto:)/i, (m) => m.toLowerCase()),
        })),
      now: {
        headline: profile.now.headline.trim(),
        focus: profile.now.focus.map((f) => f.trim()).filter(Boolean),
        updated_at: profile.now.updated_at || getTodayIso(),
      },
      uses: profile.uses
        .filter((g) => g.category.trim())
        .map((g) => ({
          category: g.category.trim(),
          items: g.items.filter((it) => it.name.trim()),
        })),
      ...(profile.cover ? { cover: normalizeCoverConfig(profile.cover) } : {}),
    };

    if (IS_MOCK_MODE) {
      mockStore.profile = structuredClone(cleanProfile);
      persistStore();
      return structuredClone(cleanProfile);
    }
    return apiFetch<PublicProfile>('/api/owner/profile', {
      method: 'PUT',
      body: JSON.stringify(cleanProfile),
    });
  },

  async exportOwnerData(): Promise<Record<string, unknown>> {
    if (IS_MOCK_MODE) {
      return {
        exported_at: new Date().toISOString(),
        mode: 'mock',
        ...structuredClone(mockStore),
      };
    }
    return apiFetch<Record<string, unknown>>('/api/owner/export');
  },
};
