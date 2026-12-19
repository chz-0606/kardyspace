import type { StationId } from '@/config/site';
import type {
  AuthStateResponse,
  EntryType,
  ExifPublic,
  FilmstripFrame,
  MaturityLevel,
  MediaUploadResult,
  OwnerCalendarItem,
  OwnerEntry,
  OwnerPhoto,
  OwnerPhotoRoll,
  OwnerResource,
  PaginatedResponse,
  PublicEntryDetail,
  PublicEntrySummary,
  PublicHomeResponse,
  PublicPhoto,
  PublicPhotoRoll,
  PublicProfile,
  PublicResource,
  PublicTimelineResponse,
  SearchResultGroup,
  TimelineDayEvent,
  Visibility,
} from '@/types/api';
import { apiFetch, setCsrfToken } from './client';
import {
  MOCK_HOME,
  MOCK_OWNER_CALENDAR,
  MOCK_OWNER_ENTRIES,
  MOCK_PHOTOS,
  MOCK_PHOTO_ROLLS,
  MOCK_PROFILE,
  MOCK_RESOURCES,
  MOCK_TIMELINE,
} from './mockData';

/**
 * 统一数据访问层（Mock 本地持久化 / 真实 FastAPI 后端双模切换）
 * ------------------------------------------------------------
 * - 默认 VITE_API_MODE=mock：
 *   全部内容（文章/TIL/随笔/信封/项目/储物间、摄影胶卷与照片、学习日历、共享资源、站点名片与 /now /uses）
 *   都会持久化保存到浏览器 localStorage，在 /desk 后台增删改后全站实时生效，刷新不丢失。
 * - 切为 VITE_API_MODE=api：
 *   严格按 backend/app/schemas/owner.py (extra="forbid") 直连 FastAPI 后端，支持乐观锁与真实图片串行压缩上传。
 */
export const IS_MOCK_MODE = (import.meta.env.VITE_API_MODE ?? 'mock') !== 'api';

const STORAGE_KEY = 'kardy_space_cms_v1';
const AUTH_KEY = 'kardy_mock_auth_v1';

interface MockCmsStore {
  profile: PublicProfile;
  entries: OwnerEntry[];
  rolls: OwnerPhotoRoll[];
  photos: OwnerPhoto[];
  calendar: OwnerCalendarItem[];
  resources: OwnerResource[];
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
    };
  });
}

function createInitialResources(): OwnerResource[] {
  return MOCK_RESOURCES.map((r) => ({
    ...r,
    visibility: 'public',
    created_at: '2026-12-15T10:00:00Z',
  }));
}

function buildDefaultStore(): MockCmsStore {
  return {
    profile: structuredClone(MOCK_PROFILE),
    entries: structuredClone(MOCK_OWNER_ENTRIES),
    rolls: createInitialRolls(),
    photos: createInitialPhotos(),
    calendar: structuredClone(MOCK_OWNER_CALENDAR),
    resources: createInitialResources(),
  };
}

function loadStore(): MockCmsStore {
  if (typeof window === 'undefined') return buildDefaultStore();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return buildDefaultStore();
    const parsed = JSON.parse(raw) as Partial<MockCmsStore>;
    const defaults = buildDefaultStore();
    return {
      profile: parsed.profile ?? defaults.profile,
      entries: Array.isArray(parsed.entries) ? parsed.entries : defaults.entries,
      rolls: Array.isArray(parsed.rolls) ? parsed.rolls : defaults.rolls,
      photos: Array.isArray(parsed.photos) ? parsed.photos : defaults.photos,
      calendar: Array.isArray(parsed.calendar) ? parsed.calendar : defaults.calendar,
      resources: Array.isArray(parsed.resources) ? parsed.resources : defaults.resources,
    };
  } catch {
    return buildDefaultStore();
  }
}

let mockStore: MockCmsStore = loadStore();

function persistStore(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(mockStore));
    return true;
  } catch {
    // 若本地上传大图撑爆 localStorage 配额，退回内存保存，不阻塞用户操作
    return false;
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

/** 计算时光信封是否处于未到拆封日的锁定态 */
function isEntryLocked(entry: OwnerEntry): boolean {
  if (entry.entry_type !== 'letter' || !entry.unlock_at) return false;
  return new Date(entry.unlock_at).getTime() > Date.now();
}

/** 将内部 OwnerEntry 投影为对外安全公开的 PublicEntryDetail */
function toPublicEntry(entry: OwnerEntry, related: PublicEntrySummary[] = []): PublicEntryDetail {
  const locked = isEntryLocked(entry);
  return {
    id: entry.id,
    slug: entry.slug,
    station_id: entry.station_id,
    entry_type: entry.entry_type,
    title: entry.title,
    summary: locked ? '' : entry.summary,
    cover_url: entry.cover_url,
    maturity: entry.maturity,
    is_locked: locked,
    unlock_at: entry.unlock_at,
    occurred_at: entry.occurred_at,
    first_published_at: entry.first_published_at,
    updated_at: entry.updated_at,
    tags: entry.tags,
    extra_meta: entry.extra_meta,
    content_md: locked ? '' : entry.content_md,
    related,
  };
}

/** 将内部 OwnerPhoto 投影为公开摄影图（关联最新胶卷标题） */
function toPublicPhoto(photo: OwnerPhoto): PublicPhoto {
  const roll = mockStore.rolls.find((r) => r.id === photo.roll_id && r.visibility === 'public');
  return {
    id: photo.id,
    roll_slug: roll?.slug ?? null,
    roll_title: roll?.title ?? null,
    series_tag: photo.series_tag || null,
    thumb_url: photo.thumb_url,
    display_url: photo.display_url,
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

/** 在 Mock 模式下用离屏 Canvas 压缩本地上传图片，确保画质清晰且可稳定写入 localStorage */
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
    el.onerror = () => reject(new Error('解析图片失败，请上传常见图片格式'));
    el.src = rawUrl;
  });

  const maxSide = 1100;
  const ratio = Math.min(1, maxSide / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
  const width = Math.max(1, Math.round((img.naturalWidth || 900) * ratio));
  const height = Math.max(1, Math.round((img.naturalHeight || 600) * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { dataUrl: rawUrl, width, height, sizeBytes: file.size };
  }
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

function buildLiveMockTimeline(): PublicTimelineResponse {
  const monthDays: Record<string, TimelineDayEvent[]> = {};
  const addDayEvent = (isoDate: string, ev: TimelineDayEvent) => {
    const key = isoDate.slice(0, 10);
    if (!key) return;
    if (!monthDays[key]) monthDays[key] = [];
    if (!monthDays[key].some((x) => x.title === ev.title && x.kind === ev.kind)) {
      monthDays[key].push(ev);
    }
  };

  // 1. 公开已发布条目
  for (const e of mockStore.entries) {
    if (e.visibility !== 'public' || e.publish_status !== 'published' || e.entry_type === 'vault') continue;
    addDayEvent(e.occurred_at, {
      kind: 'entry',
      title: e.title,
      summary: isEntryLocked(e) ? '未到拆封日的时光信封' : e.summary || '公开记录',
      route: routeForEntry(e),
      badge: e.entry_type === 'til' ? 'TIL' : e.station_id === 'studio' ? '项目' : e.station_id === 'river' ? '随笔' : '笔记',
    });
  }

  // 2. 公开摄影胶卷
  for (const r of mockStore.rolls) {
    if (r.visibility !== 'public' || !r.shot_date) continue;
    const count = mockStore.photos.filter((p) => p.roll_id === r.id && p.visibility === 'public').length;
    addDayEvent(r.shot_date, {
      kind: 'photo',
      title: `${r.title}（${count} 张）`,
      summary: r.location || r.description,
      route: `/darkroom?roll=${r.slug}`,
      badge: '摄影',
    });
  }

  // 3. 公开投影的学习计划/里程碑（绝不泄露私人备注 note）
  for (const c of mockStore.calendar) {
    if (c.visibility !== 'public') continue;
    addDayEvent(c.plan_date, {
      kind: 'milestone',
      title: c.public_title?.trim() || c.title,
      summary: c.public_summary?.trim() || (c.is_done ? '已完成公开节点' : '公开学习里程碑'),
      route: '/timeline',
      badge: c.is_done ? '已完成' : '里程碑',
    });
  }

  // 合并热力图计数
  const heatMap = new Map(MOCK_TIMELINE.heatmap.map((h) => [h.date, h.count]));
  for (const [date, evs] of Object.entries(monthDays)) {
    heatMap.set(date, Math.max(heatMap.get(date) ?? 0, evs.length));
  }
  const heatmap = Array.from(heatMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, count]) => ({ date, count }));

  // 精选胶片帧（公开 featured 照片 + featured 公开条目）
  const filmstrip: FilmstripFrame[] = [];
  for (const p of mockStore.photos) {
    if (p.visibility !== 'public' || !p.featured_in_film) continue;
    const exif = p.exif_public;
    const exifShort = [exif?.focal_length, exif?.aperture, exif?.shutter, exif?.iso ? `ISO ${exif.iso}` : '']
      .filter(Boolean)
      .join(' · ');
    filmstrip.push({
      id: `photo-${p.id}`,
      kind: 'photo',
      date: (p.shot_at ?? '2026-12-15').slice(0, 10),
      station_id: 'darkroom',
      title: p.series_tag || p.title || '光影切片',
      caption: p.back_note || '相机定格的瞬间。',
      image_url: p.display_url,
      route: '/darkroom',
      exif_short: exifShort || undefined,
    });
  }
  for (const e of mockStore.entries) {
    if (e.visibility !== 'public' || e.publish_status !== 'published' || !e.featured_in_film || isEntryLocked(e)) continue;
    filmstrip.push({
      id: `entry-${e.id}`,
      kind: 'entry',
      date: e.occurred_at.slice(0, 10),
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
    filmstrip: filmstrip.length > 0 ? filmstrip.slice(0, 8) : MOCK_TIMELINE.filmstrip,
  };
}

export interface SaveEntryInput {
  id?: number;
  title: string;
  station_id: StationId;
  entry_type: EntryType;
  summary: string;
  content_md: string;
  maturity?: MaturityLevel;
  visibility: Visibility;
  publish_status: 'draft' | 'published';
  tags?: string[];
  unlock_at?: string | null;
  featured_in_film?: boolean;
  is_pinned?: boolean;
  expected_version?: number;
}

export interface CreateRollInput {
  title: string;
  description?: string;
  shot_date?: string | null;
  location?: string;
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
  // 仅 Mock 模式本地预览补齐画幅与 EXIF（真实 API 模式下由后端 Pillow 读取 EXIF，不会下发这些扩展字段）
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
  category: PublicResource['category'];
  my_take: string;
  tips: string;
  status: PublicResource['status'];
  visibility: Visibility;
}

export const api = {
  /** 恢复默认演示数据（仅 Mock 模式有效） */
  resetMockData(): void {
    if (!IS_MOCK_MODE) return;
    mockStore = buildDefaultStore();
    persistStore();
  },

  // ==================== 公开只读接口 ====================
  async getHome(): Promise<PublicHomeResponse> {
    if (IS_MOCK_MODE) {
      return { ...MOCK_HOME, now: mockStore.profile.now };
    }
    return apiFetch<PublicHomeResponse>('/api/public/home');
  },

  async getProfile(): Promise<PublicProfile> {
    if (IS_MOCK_MODE) return structuredClone(mockStore.profile);
    return apiFetch<PublicProfile>('/api/public/profile');
  },

  async getEntries(params: {
    station?: StationId;
    entry_type?: EntryType;
    tag?: string;
    page?: number;
    page_size?: number;
  } = {}): Promise<PaginatedResponse<PublicEntrySummary>> {
    if (IS_MOCK_MODE) {
      let list = mockStore.entries
        .filter((e) => e.visibility === 'public' && e.publish_status === 'published' && e.entry_type !== 'vault')
        .map((e) => toPublicEntry(e));
      if (params.station) list = list.filter((e) => e.station_id === params.station);
      if (params.entry_type) list = list.filter((e) => e.entry_type === params.entry_type);
      if (params.tag) list = list.filter((e) => e.tags.includes(params.tag!));
      return { items: list, total: list.length, page: 1, page_size: 50 };
    }
    const q = new URLSearchParams();
    if (params.station) q.set('station', params.station);
    if (params.entry_type) q.set('entry_type', params.entry_type);
    if (params.tag) q.set('tag', params.tag);
    if (params.page) q.set('page', String(params.page));
    if (params.page_size) q.set('page_size', String(params.page_size));
    return apiFetch<PaginatedResponse<PublicEntrySummary>>(`/api/public/entries?${q.toString()}`);
  },

  async getEntryDetail(slug: string): Promise<PublicEntryDetail | null> {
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
    return apiFetch<PublicEntryDetail>(`/api/public/entries/${encodeURIComponent(slug)}`);
  },

  async getPhotoRolls(): Promise<PublicPhotoRoll[]> {
    if (IS_MOCK_MODE) {
      return mockStore.rolls
        .filter((r) => r.visibility === 'public')
        .map((r) => {
          const rollPhotos = mockStore.photos.filter((p) => p.roll_id === r.id && p.visibility === 'public');
          const cover = rollPhotos.find((p) => p.id === r.cover_photo_id) ?? rollPhotos[0];
          return {
            id: r.id,
            slug: r.slug,
            title: r.title,
            description: r.description,
            shot_date: r.shot_date ?? '2026-12-18',
            location: r.location,
            cover_thumb_url: cover?.thumb_url ?? null,
            photo_count: rollPhotos.length,
          };
        });
    }
    return apiFetch<PublicPhotoRoll[]>('/api/public/photo-rolls');
  },

  async getPhotos(params: {
    roll_slug?: string;
    color?: string;
    focal?: string;
    series?: string;
  } = {}): Promise<PaginatedResponse<PublicPhoto>> {
    if (IS_MOCK_MODE) {
      let list = mockStore.photos.filter((p) => p.visibility === 'public').map(toPublicPhoto);
      if (params.roll_slug) list = list.filter((p) => p.roll_slug === params.roll_slug);
      if (params.color && params.color !== 'all') list = list.filter((p) => p.dominant_color === params.color);
      if (params.focal && params.focal !== 'all') list = list.filter((p) => p.exif_public.focal_length === params.focal);
      if (params.series && params.series !== 'all') list = list.filter((p) => p.series_tag === params.series);
      return { items: list, total: list.length, page: 1, page_size: 48 };
    }
    const q = new URLSearchParams();
    if (params.roll_slug) q.set('roll_slug', params.roll_slug);
    if (params.color && params.color !== 'all') q.set('color', params.color);
    if (params.focal && params.focal !== 'all') q.set('focal', params.focal);
    if (params.series && params.series !== 'all') q.set('series', params.series);
    return apiFetch<PaginatedResponse<PublicPhoto>>(`/api/public/photos?${q.toString()}`);
  },

  async getTimeline(year: number, month: number): Promise<PublicTimelineResponse> {
    if (IS_MOCK_MODE) return buildLiveMockTimeline();
    return apiFetch<PublicTimelineResponse>(`/api/public/timeline?year=${year}&month=${month}`);
  },

  async getResources(category?: string): Promise<PublicResource[]> {
    if (IS_MOCK_MODE) {
      const publicList = mockStore.resources.filter((r) => r.visibility === 'public');
      if (!category || category === 'all') return publicList;
      return publicList.filter((r) => r.category === category);
    }
    const q = category && category !== 'all' ? `?category=${encodeURIComponent(category)}` : '';
    return apiFetch<PublicResource[]>(`/api/public/resources${q}`);
  },

  async search(query: string, includeOwner: boolean): Promise<SearchResultGroup> {
    const kw = query.trim().toLowerCase();
    if (IS_MOCK_MODE) {
      const match = (s: string) => !kw || s.toLowerCase().includes(kw);
      const entries = mockStore.entries
        .filter(
          (e) =>
            e.visibility === 'public' &&
            e.publish_status === 'published' &&
            e.entry_type !== 'vault' &&
            !isEntryLocked(e) &&
            (match(e.title) || match(e.summary) || e.tags.some(match)),
        )
        .map((e) => ({
          slug: e.slug,
          title: e.title,
          station_id: e.station_id,
          entry_type: e.entry_type,
          route: routeForEntry(e),
          summary: e.summary,
        }));
      const rolls = mockStore.rolls
        .filter((r) => r.visibility === 'public' && (match(r.title) || match(r.location)))
        .map((r) => ({
          slug: r.slug,
          title: r.title,
          location: r.location,
          route: `/darkroom?roll=${r.slug}`,
        }));
      const resources = mockStore.resources
        .filter((r) => r.visibility === 'public' && (match(r.name) || match(r.my_take)))
        .map((r) => ({
          id: r.id,
          name: r.name,
          my_take: r.my_take,
          url: r.url,
        }));
      const vault = includeOwner
        ? mockStore.entries
            .filter((e) => e.entry_type === 'vault' && (match(e.title) || match(e.summary) || match(e.content_md)))
            .map((e) => ({ id: e.id, title: e.title, summary: e.summary }))
        : undefined;
      return { entries, rolls, resources, vault };
    }
    const path = includeOwner
      ? `/api/owner/search?q=${encodeURIComponent(query)}`
      : `/api/public/search?q=${encodeURIComponent(query)}`;
    return apiFetch<SearchResultGroup>(path);
  },

  // ==================== 认证接口 ====================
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
    await apiFetch('/api/auth/logout', { method: 'POST' });
    setCsrfToken(null);
  },

  // ==================== 站主全量运维 CRUD：内容条目 ====================
  async getOwnerEntries(): Promise<OwnerEntry[]> {
    if (IS_MOCK_MODE) return structuredClone(mockStore.entries);
    const data = await apiFetch<PaginatedResponse<OwnerEntry> | OwnerEntry[]>('/api/owner/entries');
    return Array.isArray(data) ? data : data.items;
  },

  async saveOwnerEntry(payload: SaveEntryInput): Promise<OwnerEntry> {
    const safeVisibility: Visibility = payload.entry_type === 'vault' ? 'private' : payload.visibility;
    const cleanTags = (payload.tags ?? []).map((t) => t.trim()).filter(Boolean);
    const unlockIso =
      payload.entry_type === 'letter' && payload.unlock_at
        ? payload.unlock_at.length === 10
          ? `${payload.unlock_at}T00:00:00Z`
          : payload.unlock_at
        : null;

    if (IS_MOCK_MODE) {
      const nowIso = new Date().toISOString();
      if (payload.id) {
        const existing = mockStore.entries.find((i) => i.id === payload.id);
        if (!existing) throw new Error('记录不存在');
        if (payload.expected_version !== undefined && existing.version !== payload.expected_version) {
          throw new Error('版本冲突（409），请刷新列表后重试');
        }
        const updated: OwnerEntry = {
          ...existing,
          title: payload.title,
          station_id: payload.station_id,
          entry_type: payload.entry_type,
          summary: payload.summary,
          content_md: payload.content_md,
          maturity: payload.maturity ?? existing.maturity ?? 'seed',
          visibility: safeVisibility,
          publish_status: payload.publish_status,
          tags: cleanTags,
          unlock_at: payload.entry_type === 'letter' ? (payload.unlock_at || null) : null,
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
        cover_url: null,
        maturity: payload.maturity ?? 'seed',
        is_locked: payload.entry_type === 'letter' && Boolean(unlockIso && new Date(unlockIso).getTime() > Date.now()),
        unlock_at: payload.entry_type === 'letter' ? (payload.unlock_at || null) : null,
        occurred_at: nowIso.slice(0, 10),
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

    const baseBody = {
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
      is_pinned: Boolean(payload.is_pinned),
    };

    if (payload.id) {
      return apiFetch<OwnerEntry>(`/api/owner/entries/${payload.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          ...baseBody,
          expected_version: payload.expected_version ?? 1,
        }),
      });
    }
    return apiFetch<OwnerEntry>('/api/owner/entries', {
      method: 'POST',
      body: JSON.stringify(baseBody),
    });
  },

  async deleteOwnerEntry(id: number): Promise<void> {
    if (IS_MOCK_MODE) {
      mockStore.entries = mockStore.entries.filter((e) => e.id !== id);
      persistStore();
      return;
    }
    await apiFetch(`/api/owner/entries/${id}`, { method: 'DELETE' });
  },

  // ==================== 站主全量运维 CRUD：摄影胶卷与照片 ====================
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
        shot_date: data.shot_date || new Date().toISOString().slice(0, 10),
        location: data.location ?? '',
        cover_photo_id: null,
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
      const hasPhotos = mockStore.photos.some((p) => p.roll_id === id);
      if (hasPhotos) {
        throw new Error('该胶卷下仍有照片，请先移动或删除卷内照片后再删除胶卷');
      }
      mockStore.rolls = mockStore.rolls.filter((r) => r.id !== id);
      persistStore();
      return;
    }
    await apiFetch(`/api/owner/photo-rolls/${id}`, { method: 'DELETE' });
  },

  async getOwnerPhotos(): Promise<OwnerPhoto[]> {
    if (IS_MOCK_MODE) return structuredClone(mockStore.photos);
    return apiFetch<OwnerPhoto[]>('/api/owner/photos');
  },

  async uploadMedia(file: File, visibility: Visibility): Promise<MediaUploadResult> {
    if (IS_MOCK_MODE) {
      const { dataUrl, width, height, sizeBytes } = await compressImageInBrowser(file);
      return {
        id: Date.now(),
        usage_type: 'photo',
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
    form.append('usage_type', 'photo');
    form.append('visibility', visibility);
    return apiFetch<MediaUploadResult>('/api/owner/media/upload', {
      method: 'POST',
      body: form,
    });
  },

  async createOwnerPhoto(data: CreatePhotoInput): Promise<OwnerPhoto> {
    if (IS_MOCK_MODE) {
      const nowIso = new Date().toISOString();
      const created: OwnerPhoto = {
        id: Date.now(),
        media_id: data.media_id,
        title: data.title ?? data.series_tag,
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
      };
      mockStore.photos = [created, ...mockStore.photos];
      persistStore();
      return structuredClone(created);
    }

    return apiFetch<OwnerPhoto>('/api/owner/photos', {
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
    return apiFetch<OwnerPhoto>(`/api/owner/photos/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(apiPatch),
    });
  },

  async deleteOwnerPhoto(id: number): Promise<void> {
    if (IS_MOCK_MODE) {
      mockStore.photos = mockStore.photos.filter((p) => p.id !== id);
      persistStore();
      return;
    }
    await apiFetch(`/api/owner/photos/${id}`, { method: 'DELETE' });
  },

  // ==================== 站主全量运维 CRUD：学习日历与重要节点 ====================
  async getOwnerCalendar(): Promise<OwnerCalendarItem[]> {
    if (IS_MOCK_MODE) return structuredClone(mockStore.calendar);
    const data = await apiFetch<OwnerCalendarItem[] | { items: OwnerCalendarItem[] }>('/api/owner/calendar');
    return Array.isArray(data) ? data : data.items;
  },

  async createOwnerCalendarItem(
    item: Omit<OwnerCalendarItem, 'id' | 'completed_at' | 'output_entry_id'>,
  ): Promise<OwnerCalendarItem> {
    if (IS_MOCK_MODE) {
      const created: OwnerCalendarItem = {
        ...item,
        id: Date.now(),
        completed_at: item.is_done ? new Date().toISOString() : null,
        output_entry_id: null,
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
        is_done: item.is_done,
        visibility: item.visibility,
        public_title: item.public_title ?? '',
        public_summary: item.public_summary ?? '',
        source_entry_id: item.source_entry_id,
        note: item.note,
      }),
    });
  },

  async updateOwnerCalendarItem(
    id: number,
    patch: Partial<Omit<OwnerCalendarItem, 'id' | 'completed_at' | 'output_entry_id'>>,
  ): Promise<OwnerCalendarItem> {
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

  async promoteCalendarToDraft(id: number): Promise<OwnerEntry> {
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
        entry_type: 'til',
        summary: target.note || '由学习计划完成沉淀生成。',
        content_md: `## 完成记录\n\n原计划：${target.title}\n\n${target.note ? `> ${target.note}\n\n` : ''}待补充具体排错与收获...`,
        visibility: 'private',
        publish_status: 'draft',
      });
      mockStore.calendar = mockStore.calendar.map((c) =>
        c.id === id ? { ...c, is_done: true, completed_at: c.completed_at ?? new Date().toISOString(), output_entry_id: created.id } : c,
      );
      persistStore();
      return created;
    }
    return apiFetch<OwnerEntry>(`/api/owner/calendar/${id}/promote-draft`, { method: 'POST' });
  },

  // ==================== 站主全量运维 CRUD：共享资源库 ====================
  async getOwnerResources(): Promise<OwnerResource[]> {
    if (IS_MOCK_MODE) return structuredClone(mockStore.resources);
    return apiFetch<OwnerResource[]>('/api/owner/resources');
  },

  async createOwnerResource(data: SaveResourceInput): Promise<OwnerResource> {
    if (IS_MOCK_MODE) {
      const created: OwnerResource = {
        id: Date.now(),
        ...data,
        created_at: new Date().toISOString(),
      };
      mockStore.resources = [created, ...mockStore.resources];
      persistStore();
      return structuredClone(created);
    }
    return apiFetch<OwnerResource>('/api/owner/resources', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async updateOwnerResource(id: number, patch: Partial<SaveResourceInput>): Promise<OwnerResource> {
    if (IS_MOCK_MODE) {
      mockStore.resources = mockStore.resources.map((r) => (r.id === id ? { ...r, ...patch } : r));
      persistStore();
      return structuredClone(mockStore.resources.find((r) => r.id === id)!);
    }
    return apiFetch<OwnerResource>(`/api/owner/resources/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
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

  // ==================== 站主全量运维 CRUD：个人名片 /now /uses ====================
  async updateOwnerProfile(profile: PublicProfile): Promise<PublicProfile> {
    const cleanProfile: PublicProfile = {
      name: profile.name.trim() || 'Kardy',
      tagline: profile.tagline.trim(),
      bio: profile.bio.trim(),
      location: profile.location.trim(),
      links: profile.links.filter((l) => l.label.trim() && l.url.trim()),
      now: {
        headline: profile.now.headline.trim(),
        focus: profile.now.focus.map((f) => f.trim()).filter(Boolean),
        updated_at: profile.now.updated_at || new Date().toISOString().slice(0, 10),
      },
      uses: profile.uses
        .filter((g) => g.category.trim())
        .map((g) => ({
          category: g.category.trim(),
          items: g.items.filter((it) => it.name.trim()),
        })),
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
};
