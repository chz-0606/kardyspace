import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { m } from 'motion/react';
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Camera,
  ExternalLink,
  Film,
  Lock,
  LogOut,
  Mail,
  Plus,
  RotateCw,
  Send,
  Star,
  Wrench,
} from 'lucide-react';
import { HOME_MODULES, SITE_CONFIG } from '@/config/site';
import { api } from '@/lib/api';
import { diffCalendarDays, formatCountdownLabel, getTodayParts, toLocalDateIso } from '@/lib/date';
import { PAGE_TRANSITION } from '@/lib/motion';
import { formatExifLine, MATURITY_META } from '@/lib/utils';
import { useAuth } from '@/hooks/useAuth';
import { preloadCoverStage, useCover } from '@/hooks/useCover';
import { SpotlightCard } from '@/components/common/SpotlightCard';
import { HeroPhotoStack } from '@/components/home/HeroPhotoStack';
import { LiveClock } from '@/components/home/LiveClock';
import { NowFocusTicker } from '@/components/home/NowFocusTicker';
import { TodayJournalCard } from '@/components/home/TodayJournalCard';
import { BUILTIN_TOOLS } from '@/tools/registry';
import type {
  PublicEntrySummary,
  PublicPhoto,
  PublicProfile,
  PublicResource,
  PublicShelfItem,
  PublicTimelineResponse,
} from '@/types/api';

// 按需懒加载暗房灯箱，减小首页首屏包体
const DarkroomLightbox = lazy(() =>
  import('@/components/photo/DarkroomLightbox').then((mod) => ({ default: mod.DarkroomLightbox })),
);

const SHELF_CAT_LABEL: Record<PublicShelfItem['category'], string> = {
  movie: '电影',
  anime: '番剧',
  book: '书籍',
  game: '游戏',
  music: '音乐',
  other: '私藏',
};

function HomeShelfThumb({ item }: { item: PublicShelfItem }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className="relative w-16 h-12 shrink-0 rounded-md overflow-hidden border border-line/80 bg-[#f2f1ec] dark:bg-slate-900/90 flex items-center justify-center p-1">
      {item.cover_url && !failed ? (
        <img
          src={item.cover_url}
          alt={item.title}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="max-w-full max-h-full rounded-[2px] object-contain transition-transform duration-250 group-hover:scale-[1.04]"
        />
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center text-muted">
          <span className="text-[10px] font-semibold text-ink">{SHELF_CAT_LABEL[item.category]}</span>
          <span className="text-[10px] font-mono">★{item.rating}</span>
        </div>
      )}
    </div>
  );
}

/**
 * 首页（/）v2：晨光流光渐变 × 多元交互式 Bento 个人数字空间
 * - 右侧 5 列升级为「今日手帐 / 最近的日子」（彻底撤掉不实用的 ROS 避障模拟）
 * - 独立 <LiveClock /> 与 CSS 变量聚光卡，零每秒全局重渲染
 * - 新增「多元兴趣私藏架精选」与「公私快捷书签舱」入口；未登录时不暴露后台入口
 */
export default function HomeMapPage() {
  const { authenticated } = useAuth();
  const { replayCover } = useCover();
  const today = useMemo(() => getTodayParts(), []);

  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [photos, setPhotos] = useState<PublicPhoto[]>([]);
  const [notes, setNotes] = useState<PublicEntrySummary[]>([]);
  const [notesTotal, setNotesTotal] = useState(0);
  const [river, setRiver] = useState<PublicEntrySummary[]>([]);
  const [shelf, setShelf] = useState<PublicShelfItem[]>([]);
  const [bookmarks, setBookmarks] = useState<PublicResource[]>([]);
  const [timeline, setTimeline] = useState<PublicTimelineResponse | null>(null);

  const [expandedPhoto, setExpandedPhoto] = useState(0);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [noteFilter, setNoteFilter] = useState<'all' | 'til' | 'note'>('all');
  const [aboutFlipped, setAboutFlipped] = useState(false);
  const [postcardFlipped, setPostcardFlipped] = useState(false);

  const loadTimeline = useCallback(() => {
    api
      .getTimeline(today.year, today.month, today.iso)
      .then(setTimeline)
      .catch(() => {});
  }, [today.year, today.month, today.iso]);

  useEffect(() => {
    const controller = new AbortController();
    api.getProfile(controller.signal).then(setProfile).catch(() => {});
    api.getPhotos({ page: 1, page_size: 12 }, controller.signal).then((res) => setPhotos(res.items)).catch(() => {});
    api
      .getEntries({ station: 'library', page: 1, page_size: 12 }, controller.signal)
      .then((res) => {
        setNotes(res.items);
        setNotesTotal(res.total);
      })
      .catch(() => {});
    api.getEntries({ station: 'river', page: 1, page_size: 12 }, controller.signal).then((res) => setRiver(res.items)).catch(() => {});
    api.getShelf({}, controller.signal).then(setShelf).catch(() => {});
    loadTimeline();
    return () => controller.abort();
  }, [loadTimeline]);

  // 快捷书签：未登录仅取公开资源，退出登录立即清除私人书签并取消过期请求
  useEffect(() => {
    const controller = new AbortController();
    if (!authenticated) {
      setBookmarks((prev) => prev.filter((b) => (b as { visibility?: string }).visibility !== 'private'));
    }
    const req = authenticated
      ? api.getOwnerResources()
      : api.getResources(undefined, controller.signal);
    req
      .then((list) => {
        if (!controller.signal.aborted) setBookmarks(list);
      })
      .catch(() => {
        if (!controller.signal.aborted && !authenticated) setBookmarks([]);
      });
    return () => controller.abort();
  }, [authenticated]);

  const focusList = profile?.now.focus ?? [];
  const visibleNotes = notes.filter((n) => noteFilter === 'all' || n.entry_type === noteFilter).slice(0, 3);
  const postcardEntry = river.find((r) => r.cover_url);
  const latestEssay = river.find((r) => r.entry_type !== 'letter');
  const lockedLetter = river.find((r) => r.entry_type === 'letter' && r.is_locked);
  const lockedUnlockLocalIso = lockedLetter?.unlock_at ? toLocalDateIso(lockedLetter.unlock_at) : null;
  const daysUntilUnlock = lockedUnlockLocalIso
    ? Math.max(0, diffCalendarDays(today.iso, lockedUnlockLocalIso))
    : null;

  // 优先展示精选胶片照片，其次按最新取前 4 张
  const ribbonPhotos = useMemo(() => {
    const featured = photos.filter((p) => p.featured_in_film);
    const merged = [...featured, ...photos.filter((p) => !p.featured_in_film)];
    return merged.slice(0, 4);
  }, [photos]);

  const pinnedBookmarks = useMemo(() => {
    const safeList = authenticated
      ? bookmarks
      : bookmarks.filter((b) => (b as { visibility?: string }).visibility !== 'private');
    const pinned = safeList.filter((b) => b.is_pinned);
    return (pinned.length > 0 ? pinned : safeList).slice(0, 4);
  }, [bookmarks, authenticated]);

  return (
    <m.div {...PAGE_TRANSITION} className="space-y-6">
      {/* ==================== Hero 主视觉带（12 列：7 + 5） ==================== */}
      <SpotlightCard interactive lift={false} className="p-6 sm:p-8 lg:p-10">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs mb-5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-life-soft border border-life/25 text-life font-semibold">
              <span className="lamp-pulse w-2 h-2 rounded-full bg-life" />
              {SITE_CONFIG.hero.statusText}
            </span>
            <LiveClock className="px-3 py-1 rounded-full bg-surface-subtle border border-line font-mono tabular-nums text-muted" />
          </div>

          <button
            type="button"
            onMouseEnter={preloadCoverStage}
            onFocus={preloadCoverStage}
            onClick={() => replayCover()}
            title="退出主页，回到「越过晨昏线」全屏封面"
            aria-label="退出主页，返回全屏开屏封面"
            className="group inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-line bg-surface-subtle/85 hover:bg-surface-solid hover:border-life/40 text-muted hover:text-ink font-medium transition-all cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
            <span>退出</span>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-5">
            <h1 className="text-[1.65rem] sm:text-4xl lg:text-[2.7rem] font-extrabold tracking-tight leading-[1.2] text-ink text-balance">
              {SITE_CONFIG.hero.headlineLine1}
              <br />
              <span className="gradient-text">{SITE_CONFIG.hero.headlineHighlight}</span>
            </h1>

            <p className="text-sm sm:text-base text-muted leading-relaxed max-w-xl">
              {profile?.bio ??
                '这里是我的个人数字空间：记下每天的日程与心情、收藏喜欢的书影音游戏、存放光影切片，也备着顺手的轻工具与云中转站。'}
            </p>

            {/* 无缝流动 /now 近况焦点条 */}
            <NowFocusTicker items={focusList} />

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                to="/timeline"
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-life to-sky-600 dark:from-teal-500/85 dark:to-cyan-600/85 text-white text-sm font-semibold inline-flex items-center gap-2 shadow-[0_8px_22px_-6px_rgba(11,122,108,0.42)] dark:shadow-[0_8px_24px_-6px_rgba(45,212,191,0.28)] hover:brightness-105 hover:-translate-y-0.5 transition-all"
              >
                打开互动日历 <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/darkroom"
                className="min-h-[44px] px-5 py-2.5 rounded-xl border border-line bg-surface-solid hover:border-life text-ink text-sm font-semibold inline-flex items-center gap-2 transition-colors"
              >
                <Camera className="w-4 h-4 text-life" /> 逛摄影暗房
              </Link>
              {authenticated ? (
                <Link
                  to="/desk/write"
                  className="min-h-[44px] px-4 py-2.5 rounded-xl text-xs font-semibold text-explore hover:underline inline-flex items-center gap-1"
                >
                  进入运维书桌 <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
              ) : (
                <Link
                  to="/drop"
                  className="min-h-[44px] px-4 py-2.5 rounded-xl text-xs font-semibold text-muted hover:text-life inline-flex items-center gap-1 transition-colors"
                >
                  <Send className="w-3.5 h-3.5" /> 凭提取码取件
                </Link>
              )}
            </div>
          </div>

          {/* 右侧：可拖拽甩动的 3D 相片堆 */}
          <div className="lg:col-span-5">
            <HeroPhotoStack photos={photos} onOpenLightbox={setLightboxIdx} />
          </div>
        </div>
      </SpotlightCard>

      {/* ==================== Bento 第一行：暗房精选横卷 (7) + 今日手帐 (5) ==================== */}
      {(HOME_MODULES.photoRibbon || HOME_MODULES.todayJournal) && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {HOME_MODULES.photoRibbon && (
            <SpotlightCard
              className={`${
                HOME_MODULES.todayJournal ? 'lg:col-span-7' : 'lg:col-span-12'
              } p-5 sm:p-6 flex flex-col justify-between gap-5`}
            >
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1.5">
                  <span className="block text-[11px] font-mono uppercase tracking-[0.12em] text-life font-semibold">
                    GALLERY · 光影切片
                  </span>
                  <h2 className="text-lg sm:text-[19px] font-bold tracking-tight text-ink leading-snug">
                    暗房精选横卷
                  </h2>
                  <p className="text-xs text-muted leading-relaxed">
                    悬停或点击任意相片平滑展开，点大图进入护眼暗房灯箱
                  </p>
                </div>
                <Link
                  to="/darkroom"
                  className="shrink-0 min-h-[34px] px-3 py-1 rounded-xl border border-line bg-surface-solid hover:border-life text-xs font-semibold text-ink inline-flex items-center gap-1"
                >
                  全部作品 <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              <div className="flex flex-col sm:flex-row gap-3 h-auto sm:h-[240px]">
                {ribbonPhotos.map((photo, idx) => {
                  const isExp = expandedPhoto === idx;
                  const globalIdx = Math.max(0, photos.findIndex((p) => p.id === photo.id));
                  return (
                    <button
                      key={photo.id}
                      type="button"
                      onMouseEnter={() => setExpandedPhoto(idx)}
                      onFocus={() => setExpandedPhoto(idx)}
                      onClick={() => (isExp ? setLightboxIdx(globalIdx) : setExpandedPhoto(idx))}
                      style={{ flexGrow: isExp ? 3.1 : 1, flexBasis: 0 }}
                      className={`group relative h-36 sm:h-full min-w-0 rounded-2xl overflow-hidden bg-surface-subtle cursor-pointer text-left transition-[flex-grow,transform,box-shadow,filter] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-life ${
                        isExp
                          ? 'shadow-[0_14px_34px_-12px_rgba(11,122,108,0.32)] ring-1 ring-life/30'
                          : 'shadow-[0_4px_16px_-8px_rgba(15,23,42,0.16)] opacity-90 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={photo.thumb_url}
                        alt={photo.series_tag || '摄影作品'}
                        className={`w-full h-full object-cover transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                          isExp ? 'scale-[1.03]' : 'scale-[1.01] group-hover:scale-[1.04]'
                        }`}
                      />
                      {/* 极细腻的玻璃内描边，彻底告别浅色模式生硬黑框 */}
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 rounded-2xl ring-1 ring-inset ring-white/45 dark:ring-white/12"
                      />
                      <div
                        className={`absolute inset-x-0 bottom-0 p-3.5 bg-gradient-to-t from-slate-950/60 via-slate-950/18 to-transparent text-white transition-all duration-400 ease-out ${
                          isExp ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-1 sm:group-hover:opacity-90 sm:group-hover:translate-y-0'
                        }`}
                      >
                        <div className="text-xs font-bold truncate drop-shadow-xs">
                          {photo.exif_public.location || photo.series_tag || '光影切片'}
                        </div>
                        {isExp && (
                          <div className="font-mono text-[11px] text-white/85 truncate mt-0.5 drop-shadow-xs">
                            {formatExifLine(photo.exif_public) || '点击查看大图'}
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </SpotlightCard>
          )}

          {HOME_MODULES.todayJournal && (
            <div className={`${HOME_MODULES.photoRibbon ? 'lg:col-span-5' : 'lg:col-span-12'} h-full`}>
              <TodayJournalCard timeline={timeline} onTimelineChanged={loadTimeline} />
            </div>
          )}
        </section>
      )}

      {/* ==================== Bento 第二行：私藏架 (4) + 笔记TIL (4) + 书签与微工具舱 (4) ==================== */}
      <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-5">
        {/* Col 1：多元兴趣私藏架 */}
        {HOME_MODULES.mediaShelf && (
          <SpotlightCard className="lg:col-span-4 p-5 sm:p-6 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-1">
                  <span className="block text-[11px] font-mono uppercase tracking-[0.12em] text-explore font-semibold">
                    MEDIA SHELF · 多元私藏
                  </span>
                  <h2 className="text-lg font-bold text-ink leading-snug">最近在看与强推</h2>
                  <p className="text-xs text-muted leading-relaxed">电影、番剧、书籍与游戏的个人短评</p>
                </div>
                <Film className="w-5 h-5 text-explore shrink-0" />
              </div>

              <div className="space-y-2.5">
                {shelf.slice(0, 3).map((item) => (
                  <Link
                    key={item.id}
                    to={`/shelf?item=${item.id}`}
                    className="group flex items-center gap-3 rounded-xl border border-line/70 bg-surface-solid/85 hover:border-life/60 hover:-translate-y-0.5 hover:shadow-md p-2.5 transition-all duration-200"
                  >
                    <HomeShelfThumb item={item} />
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-bold text-ink group-hover:text-life transition-colors truncate">
                          {item.title}
                        </span>
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-mono text-amber-600 dark:text-amber-400 shrink-0">
                          <Star className="w-2.5 h-2.5 fill-current" />
                          {item.rating}
                        </span>
                      </div>
                      <p className="text-[11px] text-muted line-clamp-2 leading-relaxed">
                        {item.comment || item.creator}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            </div>

            <Link
              to="/shelf"
              className="pt-3 ticket-divider text-xs font-semibold text-life hover:underline inline-flex items-center justify-between"
            >
              <span>逛完整私藏架（共 {shelf.length} 部）</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </SpotlightCard>
        )}

        {/* Col 2：笔记与小记 */}
        {HOME_MODULES.notesAndTil && (
          <SpotlightCard className="lg:col-span-4 p-5 sm:p-6 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-1">
                  <span className="block text-[11px] font-mono uppercase tracking-[0.12em] text-life font-semibold">
                    NOTES · 思考归档
                  </span>
                  <h2 className="text-lg font-bold text-ink leading-snug">笔记与小记</h2>
                </div>
                {authenticated ? (
                  <Link
                    to="/desk/write?new=til"
                    className="shrink-0 min-h-[28px] px-2.5 py-1 rounded-lg bg-life-soft text-life text-[11px] font-semibold inline-flex items-center gap-1 hover:opacity-90 transition-opacity"
                  >
                    <Plus className="w-3 h-3" /> 写小记
                  </Link>
                ) : (
                  <BookOpen className="w-5 h-5 text-life shrink-0" />
                )}
              </div>

              <div className="inline-flex rounded-xl border border-line bg-surface-subtle p-0.5 text-xs">
                {(
                  [
                    ['all', '全部'],
                    ['til', '随手小记'],
                    ['note', '深度长文'],
                  ] as const
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setNoteFilter(k)}
                    className={`px-2.5 py-1 rounded-lg font-medium cursor-pointer transition-colors ${
                      noteFilter === k ? 'bg-surface-solid text-ink shadow-xs' : 'text-muted hover:text-ink'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="space-y-2.5">
                {visibleNotes.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-line bg-surface-subtle/50 p-5 text-center space-y-3">
                    <p className="text-xs text-muted leading-relaxed">
                      {notes.length === 0
                        ? authenticated
                          ? '这里还没有公开的笔记或小记，随时记下几行灵感或一篇整理。'
                          : '暂无公开笔记，整理好后会陆续放在这里。'
                        : '当前筛选分类下还没有内容。'}
                    </p>
                    {notes.length > 0 && noteFilter !== 'all' ? (
                      <button
                        type="button"
                        onClick={() => setNoteFilter('all')}
                        className="px-3 py-1 rounded-lg border border-line bg-surface-solid text-xs font-semibold text-ink hover:border-life cursor-pointer"
                      >
                        查看全部笔记
                      </button>
                    ) : authenticated ? (
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        <Link
                          to="/desk/write?new=til"
                          className="px-3 py-1.5 rounded-lg bg-explore-soft text-explore text-xs font-semibold inline-flex items-center gap-1 hover:opacity-90"
                        >
                          <Plus className="w-3 h-3" /> 写随手小记
                        </Link>
                        <Link
                          to="/desk/write?new=note"
                          className="px-3 py-1.5 rounded-lg bg-life-soft text-life text-xs font-semibold inline-flex items-center gap-1 hover:opacity-90"
                        >
                          <Plus className="w-3 h-3" /> 写深度长文
                        </Link>
                      </div>
                    ) : null}
                  </div>
                ) : (
                  visibleNotes.map((item) => {
                    const mInfo = item.maturity ? MATURITY_META[item.maturity] : null;
                    const isQuickNote = item.entry_type === 'til';
                    return (
                      <Link
                        key={item.slug}
                        to={`/library/${item.slug}`}
                        className="block rounded-xl border border-line/70 bg-surface-solid/85 hover:border-life/60 hover:-translate-y-0.5 hover:shadow-md p-3 transition-all duration-200 space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-muted">
                          <span className={`font-sans font-semibold ${isQuickNote ? 'text-explore' : 'text-life'}`}>
                            {isQuickNote ? '随手小记' : '深度长文'}
                          </span>
                          <span>
                            {mInfo ? `${mInfo.icon} ` : ''}
                            {toLocalDateIso(item.occurred_at)}
                          </span>
                        </div>
                        <div className="text-sm font-bold text-ink line-clamp-1">{item.title}</div>
                        {item.summary && <p className="text-xs text-muted line-clamp-1">{item.summary}</p>}
                      </Link>
                    );
                  })
                )}
              </div>
            </div>

            <Link
              to="/library"
              className="pt-3 ticket-divider text-xs font-semibold text-life hover:underline inline-flex items-center justify-between"
            >
              <span>进入全部笔记（共 {notesTotal || notes.length} 篇）</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </SpotlightCard>
        )}

        {/* Col 3：公私快捷书签舱 + 微工具 + 云中转站直达 */}
        {HOME_MODULES.bookmarkDock && (
          <SpotlightCard className="lg:col-span-4 md:col-span-2 p-5 sm:p-6 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-1">
                  <span className="block text-[11px] font-mono uppercase tracking-[0.12em] text-life font-semibold">
                    DOCK &amp; TOOLS · 快捷舱
                  </span>
                  <h2 className="text-lg font-bold text-ink leading-snug">书签磁贴与顺手工具</h2>
                  <p className="text-xs text-muted leading-relaxed">
                    {authenticated ? '已解锁私人快捷书签 + 云中转站' : '常用宝藏站点与免登录微工具'}
                  </p>
                </div>
                <Wrench className="w-5 h-5 text-life shrink-0" />
              </div>

              {/* 快捷书签磁贴 */}
              <div className="grid grid-cols-2 gap-2">
                {pinnedBookmarks.map((b) => (
                  <a
                    key={b.id}
                    href={b.url}
                    target="_blank"
                    rel="noreferrer"
                    className="group rounded-xl border border-line/70 bg-surface-solid/85 hover:border-life/60 hover:-translate-y-0.5 hover:shadow-md p-2.5 transition-all duration-200 flex items-center justify-between gap-1.5 text-xs"
                  >
                    <span className="font-semibold text-ink group-hover:text-life truncate">{b.name}</span>
                    <ExternalLink className="w-3 h-3 text-muted shrink-0" />
                  </a>
                ))}
              </div>

              {/* 快捷入口：云中转站 + 常用微工具 */}
              <div className="grid grid-cols-2 gap-2 pt-1">
                <Link
                  to="/drop"
                  className="rounded-xl border border-explore/30 bg-explore-soft/50 hover:border-explore p-2.5 text-xs font-bold text-explore inline-flex items-center justify-between"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Send className="w-3.5 h-3.5" /> 云中转站
                  </span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
                {BUILTIN_TOOLS.slice(0, 1).map((tool) => (
                  <Link
                    key={tool.key}
                    to={`/tools/${tool.key}`}
                    className="rounded-xl border border-life/30 bg-life-soft/50 hover:border-life p-2.5 text-xs font-bold text-life inline-flex items-center justify-between"
                  >
                    <span className="truncate">{tool.title}</span>
                    <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                  </Link>
                ))}
              </div>
            </div>

            <Link
              to="/tools"
              className="pt-3 ticket-divider text-xs font-semibold text-life hover:underline inline-flex items-center justify-between"
            >
              <span>全部 6 个微工具与完整书签舱</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </SpotlightCard>
        )}
      </section>

      {/* ==================== Bento 第三行：关于名片 (5) + 日常明信片与时光信封 (7) ==================== */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {HOME_MODULES.aboutFlipCard && (
          <SpotlightCard className="lg:col-span-5 p-5 sm:p-6 flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-mono uppercase tracking-wider text-life font-semibold">
                ABOUT · 关于站主
              </span>
              <button
                type="button"
                onClick={() => setAboutFlipped((v) => !v)}
                className="min-h-[32px] px-2.5 py-1 rounded-lg border border-line bg-surface-solid text-xs font-medium text-muted hover:text-ink inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCw className={`w-3.5 h-3.5 transition-transform ${aboutFlipped ? 'rotate-180' : ''}`} />
                {aboutFlipped ? '回正面' : '翻看联系'}
              </button>
            </div>

            {!aboutFlipped ? (
              <div className="space-y-3.5">
                <div className="flex items-center gap-3.5">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-life via-sky-600 to-explore text-white flex items-center justify-center font-mono text-lg font-bold shadow-sm">
                    K
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-ink">{profile?.name ?? 'Kardy'}</h2>
                    <p className="text-xs text-muted">{profile?.location ?? '东八区'}</p>
                  </div>
                </div>
                <p className="text-xs sm:text-sm text-muted leading-relaxed">
                  {profile?.tagline ?? '把日常光影、多元热爱与顺手小工具装进一座自由生长的数字空间。'}
                </p>
                <div className="flex flex-wrap gap-1.5 text-xs">
                  {['日常记录', '光影切片', '书影音私藏', '顺手工具'].map((tag) => (
                    <span key={tag} className="px-2.5 py-1 rounded-full bg-surface-subtle border border-line text-ink">
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="text-sm font-bold text-ink">在这里可以找到我</div>
                {(profile?.links ?? []).map((link) => (
                  <a
                    key={link.label}
                    href={link.url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-between px-3 py-2 rounded-xl bg-surface-solid border border-line hover:border-life text-xs transition-colors"
                  >
                    <span className="font-semibold text-ink">{link.label}</span>
                    <span className="font-mono text-muted inline-flex items-center gap-1">
                      {link.handle} <ExternalLink className="w-3 h-3" />
                    </span>
                  </a>
                ))}
              </div>
            )}

            <Link
              to="/start"
              className="pt-3 ticket-divider text-xs font-semibold text-life hover:underline inline-flex items-center justify-between"
            >
              <span>查看完整 /now 与 /uses 好物清单</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </SpotlightCard>
        )}

        {HOME_MODULES.riverAndCapsule && (
          <SpotlightCard className="lg:col-span-7 p-5 sm:p-6 flex flex-col justify-between gap-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-[11px] font-mono uppercase tracking-wider text-explore font-semibold">
                  JOURNAL &amp; CAPSULE · 日常随笔与信封
                </span>
                <h2 className="text-lg font-bold text-ink mt-0.5">生活明信片 &amp; 时光信封</h2>
              </div>
              <Link
                to="/river"
                className="shrink-0 min-h-[34px] px-3 py-1 rounded-xl border border-line bg-surface-solid hover:border-life text-xs font-semibold text-ink inline-flex items-center gap-1"
              >
                全部随笔 <ArrowUpRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {postcardEntry ? (
                <div className="rounded-2xl border border-line bg-surface-solid/85 p-3.5 flex flex-col justify-between gap-2.5">
                  {!postcardFlipped ? (
                    <>
                      <div className="h-28 rounded-xl overflow-hidden bg-surface-subtle relative shadow-xs">
                        <img
                          src={postcardEntry.cover_url ?? ''}
                          alt={postcardEntry.title}
                          className="w-full h-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => setPostcardFlipped(true)}
                          className="absolute top-2 right-2 px-2 py-0.5 rounded-md bg-black/55 text-white text-[11px] cursor-pointer"
                        >
                          ↻ 看背面
                        </button>
                      </div>
                      <div>
                        <Link
                          to={`/river/${postcardEntry.slug}`}
                          className="text-sm font-bold text-ink hover:text-life line-clamp-1"
                        >
                          {postcardEntry.title}
                        </Link>
                        <p className="text-xs text-muted line-clamp-1 mt-0.5">{postcardEntry.summary}</p>
                      </div>
                    </>
                  ) : (
                    <div className="h-full flex flex-col justify-between min-h-[164px]">
                      <div className="flex items-center justify-between text-[11px] font-mono text-explore">
                        <span>POSTCARD BACK</span>
                        <button
                          type="button"
                          onClick={() => setPostcardFlipped(false)}
                          className="text-muted hover:text-ink cursor-pointer"
                        >
                          ↺ 回正面
                        </button>
                      </div>
                      <p className="text-xs font-serif text-ink leading-relaxed">
                        “{String(postcardEntry.extra_meta.postcard_note ?? postcardEntry.summary)}”
                      </p>
                      <span className="text-[11px] font-mono text-muted">
                        📍 {String(postcardEntry.extra_meta.postcard_location ?? '生活切片')}
                      </span>
                    </div>
                  )}
                </div>
              ) : latestEssay ? (
                <Link
                  to={`/river/${latestEssay.slug}`}
                  className="rounded-2xl border border-line bg-surface-solid/85 hover:border-life/60 p-4 flex flex-col justify-between gap-2.5 transition-colors"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-mono text-muted">
                      <span className="font-sans font-semibold text-life">最新随笔</span>
                      <span>{toLocalDateIso(latestEssay.occurred_at)}</span>
                    </div>
                    <div className="text-sm font-bold text-ink line-clamp-1">{latestEssay.title}</div>
                    <p className="text-xs text-muted line-clamp-2 leading-relaxed">
                      {latestEssay.summary || '点击阅读这篇随笔全文...'}
                    </p>
                  </div>
                  <div className="text-[11px] text-life font-semibold inline-flex items-center justify-between pt-2 border-t border-dashed border-line">
                    <span>{authenticated ? '给随笔配封面即可翻转成明信片' : '读完整随笔'}</span>
                    <ArrowRight className="w-3 h-3" />
                  </div>
                </Link>
              ) : (
                <div className="rounded-2xl border border-dashed border-line bg-surface-subtle/50 p-4 flex flex-col justify-between gap-2 text-xs text-muted">
                  <span className="font-semibold text-ink">生活明信片</span>
                  <p>
                    {authenticated
                      ? '写一篇日常随笔并上传封面图，就会变成一张可以翻转的明信片。'
                      : '暂无公开随笔，敬请期待。'}
                  </p>
                  {authenticated && (
                    <Link
                      to="/desk/write?new=essay"
                      className="font-semibold text-life hover:underline inline-flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" /> 写第一篇随笔
                    </Link>
                  )}
                </div>
              )}

              {/* 封蜡时光信封（仅存在真实锁定时光信封时展示倒计时，否则显示真实空态） */}
              {lockedLetter ? (
                <div className="rounded-2xl border border-dashed border-explore/40 bg-explore-soft/45 p-4 flex flex-col justify-between gap-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1 font-semibold text-explore">
                      <Lock className="w-3.5 h-3.5" /> 封蜡时光信封
                    </span>
                    <Mail className="w-4 h-4 text-explore/70" />
                  </div>
                  <div className="space-y-1">
                    <div className="text-sm font-bold text-ink">{lockedLetter.title}</div>
                    <p className="text-xs text-muted leading-relaxed">
                      正文由后端按服务器时间封存保护，未到拆封日绝不泄露。
                    </p>
                  </div>
                  <div className="pt-2 border-t border-dashed border-explore/30 flex items-center justify-between font-mono text-xs tabular-nums">
                    <span className="text-muted">解锁：{lockedUnlockLocalIso}</span>
                    <span className="font-bold text-explore">
                      {daysUntilUnlock !== null ? formatCountdownLabel(daysUntilUnlock) : '封存中'}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-line bg-surface-subtle/50 p-4 flex flex-col justify-between gap-2 text-xs text-muted">
                  <span className="inline-flex items-center gap-1 font-semibold text-ink">
                    <Mail className="w-3.5 h-3.5 text-life" /> 时光信封
                  </span>
                  <p>当前没有尚未到期的封存信件，所有已寄出的信都可以直接拆开阅读。</p>
                  <div className="flex items-center justify-between gap-2">
                    <Link to="/river" className="font-semibold text-life hover:underline">
                      去随笔页看看 →
                    </Link>
                    {authenticated && (
                      <Link
                        to="/desk/write?new=letter"
                        className="font-semibold text-explore hover:underline inline-flex items-center gap-0.5"
                      >
                        <Plus className="w-3 h-3" /> 封存一封信
                      </Link>
                    )}
                  </div>
                </div>
              )}
            </div>
          </SpotlightCard>
        )}
      </section>

      {/* 按需懒加载暗房沉浸灯箱 */}
      {lightboxIdx !== null && (
        <Suspense fallback={null}>
          <DarkroomLightbox
            photos={photos}
            currentIndex={lightboxIdx}
            onClose={() => setLightboxIdx(null)}
            onChangeIndex={setLightboxIdx}
          />
        </Suspense>
      )}
    </m.div>
  );
}
