import type { StationId } from '@/config/site';

/**
 * 与 docs/api-contract.md (v2) 严格 1:1 对齐的前后端类型定义
 */

export type EntryType = 'essay' | 'note' | 'til' | 'letter' | 'project' | 'vault';
export type MaturityLevel = 'seed' | 'growing' | 'evergreen';
export type Visibility = 'public' | 'private';
export type PublishStatus = 'draft' | 'published';

export type CalendarKind =
  | 'milestone'
  | 'study'
  | 'course'
  | 'project'
  | 'life'
  | 'event'
  | 'anniversary'
  | 'mood';

export type CalendarColorKey = '' | 'amber' | 'mint' | 'sky' | 'violet' | 'rose' | 'slate';

export type CalendarIconKey =
  | ''
  | 'star'
  | 'flag'
  | 'camera'
  | 'book'
  | 'coffee'
  | 'heart'
  | 'cake'
  | 'sparkles'
  | 'code'
  | 'music'
  | 'gamepad'
  | 'plane';

export type ShelfCategory = 'movie' | 'anime' | 'book' | 'game' | 'music' | 'other';
export type ShelfStatus = 'favorite' | 'doing' | 'done' | 'wishlist';
export type ShelfAccent = '' | 'sky' | 'mint' | 'peach' | 'violet' | 'rose' | 'ink';

export interface NowSnapshot {
  headline: string;
  focus: string[];
  updated_at: string;
}

export interface UsesGroup {
  category: string;
  items: { name: string; detail: string; note?: string }[];
}

export interface CoverConfig {
  enabled: boolean;
  show_ring: boolean;
  show_constellations: boolean;
}

export interface PublicProfile {
  name: string;
  tagline: string;
  bio: string;
  location: string;
  links: { label: string; url: string; handle: string }[];
  now: NowSnapshot;
  uses: UsesGroup[];
  cover?: CoverConfig;
}

export interface HomeFeaturedItem {
  kind: 'entry' | 'photo_roll';
  slug: string;
  title: string;
  summary: string;
  occurred_at: string;
  badge: string;
  cover_url: string | null;
}

export interface HomeStationSummary {
  station_id: StationId;
  public_count: number;
  recently_active: boolean;
  latest_published_at: string | null;
  featured: HomeFeaturedItem | null;
}

export interface PublicHomeResponse {
  now: NowSnapshot;
  stations: HomeStationSummary[];
}

export interface PublicEntrySummary {
  id: number;
  slug: string;
  station_id: StationId;
  entry_type: EntryType;
  title: string;
  summary: string;
  cover_url: string | null;
  maturity: MaturityLevel | null;
  is_locked: boolean;
  unlock_at: string | null;
  occurred_at: string;
  first_published_at: string | null;
  updated_at: string;
  tags: string[];
  extra_meta: Record<string, unknown>;
}

export interface PublicEntryDetail extends PublicEntrySummary {
  content_md: string;
  related: PublicEntrySummary[];
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
}

export interface ExifPublic {
  camera?: string | null;
  lens?: string | null;
  focal_length?: string | null;
  aperture?: string | null;
  shutter?: string | null;
  iso?: string | null;
  shot_at?: string | null;
  location?: string | null;
}

export interface PublicPhotoRoll {
  id: number;
  slug: string;
  title: string;
  description: string;
  shot_date: string;
  location: string;
  cover_thumb_url: string | null;
  photo_count: number;
}

export interface PublicPhoto {
  id: number;
  roll_slug: string | null;
  roll_title: string | null;
  series_tag: string | null;
  thumb_url: string;
  display_url: string;
  width: number;
  height: number;
  exif_public: ExifPublic;
  dominant_color: 'warm' | 'blue' | 'green' | 'mono' | 'neutral';
  back_note: string;
  shot_at: string;
  featured_in_film: boolean;
}

export interface TimelineDayEvent {
  kind: 'entry' | 'photo' | 'milestone' | 'anniversary';
  title: string;
  summary: string;
  route: string;
  badge?: string;
  color_key?: CalendarColorKey;
  icon_key?: CalendarIconKey;
}

export interface UpcomingEvent {
  id: number;
  date: string;
  title: string;
  summary: string;
  kind: string;
  icon_key: CalendarIconKey;
  color_key: CalendarColorKey;
  days_left: number;
}

export interface OnThisDayItem {
  year: number;
  date: string;
  kind: 'photo' | 'entry';
  title: string;
  summary: string;
  route: string;
  thumb_url: string | null;
}

export interface FilmstripFrame {
  id: string;
  kind: 'photo' | 'entry';
  date: string;
  station_id: StationId;
  title: string;
  caption: string;
  image_url: string | null;
  route: string;
  exif_short?: string;
}

export interface PublicTimelineResponse {
  heatmap: { date: string; count: number }[];
  month_days: Record<string, TimelineDayEvent[]>;
  upcoming: UpcomingEvent[];
  on_this_day: OnThisDayItem[];
  filmstrip: FilmstripFrame[];
}

export interface PublicResource {
  id: number;
  name: string;
  url: string;
  category: string;
  my_take: string;
  tips: string;
  status: 'using' | 'occasional' | 'archived';
  is_pinned?: boolean;
  icon_key?: string;
}

export interface PublicShelfItem {
  id: number;
  title: string;
  category: ShelfCategory;
  creator: string;
  status: ShelfStatus;
  rating: number;
  comment: string;
  cover_url: string;
  accent_color: ShelfAccent;
  occurred_at: string;
}

export interface OwnerShelfItem extends PublicShelfItem {
  cover_media_id: number | null;
  visibility: Visibility;
  updated_at?: string;
}

export interface DropItem {
  id: number;
  kind: 'text' | 'file';
  title: string;
  content_text: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  pickup_code: string | null;
  expires_at: string | null;
  burn_after_read: boolean;
  download_count: number;
  created_at: string;
  download_url?: string | null;
}

export interface PublicDropPickup {
  id?: number;
  kind: 'text' | 'file';
  title: string;
  content_text: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  expires_at: string | null;
  burn_after_read: boolean;
  download_url: string | null;
}

export interface SearchResultGroup {
  entries: {
    id?: number;
    slug: string;
    title: string;
    station_id: StationId;
    entry_type: EntryType;
    route: string;
    edit_route?: string;
    visibility?: Visibility;
    publish_status?: PublishStatus;
    summary: string;
  }[];
  rolls: { id?: number; slug: string; title: string; location: string; route: string; visibility?: Visibility }[];
  resources: { id: number; name: string; my_take: string; url: string }[];
  shelf?: { id: number; title: string; category: ShelfCategory; comment: string; route?: string }[];
  vault?: { id: number; title: string; summary: string; edit_route?: string }[];
  photos?: { id: number; title: string; series_tag?: string; route?: string }[];
  calendar?: { id: number; title: string; plan_date?: string; route?: string }[];
}

export interface AuthStateResponse {
  authenticated: boolean;
  username: string | null;
  csrf_token: string | null;
}

export interface OwnerEntry extends PublicEntryDetail {
  visibility: Visibility;
  publish_status: PublishStatus;
  draft_content_md: string | null;
  cover_media_id?: number | null;
  media_ids?: number[];
  version: number;
  featured_in_film: boolean;
  is_pinned: boolean;
}

export interface OwnerCalendarItem {
  id: number;
  title: string;
  kind: CalendarKind;
  plan_date: string;
  due_date: string | null;
  is_done: boolean;
  completed_at: string | null;
  visibility: Visibility;
  public_title: string | null;
  public_summary: string | null;
  source_entry_id: number | null;
  output_entry_id: number | null;
  note: string;
  color_key: CalendarColorKey;
  icon_key: CalendarIconKey;
  repeat_rule: 'none' | 'yearly';
  is_pinned: boolean;
  public_countdown: boolean;
}

export interface OwnerPhotoRoll {
  id: number;
  slug: string;
  title: string;
  description: string;
  shot_date: string | null;
  location: string;
  cover_photo_id: number | null;
  visibility: Visibility;
  first_published_at: string | null;
}

export interface OwnerPhoto {
  id: number;
  media_id: number;
  title: string;
  roll_id: number | null;
  sort_order: number;
  series_tag: string;
  back_note: string;
  shot_at: string | null;
  featured_in_film: boolean;
  visibility: Visibility;
  tags: string[];
  first_published_at: string | null;
  thumb_url: string;
  display_url: string;
  width?: number;
  height?: number;
  exif_public?: ExifPublic;
  dominant_color?: 'warm' | 'blue' | 'green' | 'mono' | 'neutral';
  effective_public?: boolean;
}

export interface OwnerResource extends PublicResource {
  visibility: Visibility;
  created_at?: string;
}

export interface MediaUploadResult {
  id: number;
  usage_type: string;
  visibility: Visibility;
  mime_type: string;
  size_bytes: number;
  width: number;
  height: number;
  thumb_url: string;
  display_url: string;
  public_display_url?: string | null;
  exif_public: ExifPublic;
  dominant_color: 'warm' | 'blue' | 'green' | 'mono' | 'neutral';
}
