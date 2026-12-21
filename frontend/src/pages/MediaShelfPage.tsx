import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { m, useReducedMotion } from 'motion/react';
import {
  BookOpen,
  Film,
  Gamepad2,
  LayoutGrid,
  Lock,
  Music,
  Pencil,
  Plus,
  RefreshCw,
  Sparkles,
  Star,
  Trash2,
  Tv,
  X,
} from 'lucide-react';
import { api } from '@/lib/api';
import { PAGE_TRANSITION, SPRING_SNAPPY } from '@/lib/motion';
import {
  clearArtworkMetricsCache,
  useArtworkMetrics,
} from '@/lib/shelfLayout';
import {
  ARCHIVE_CATEGORIES,
  SHELF_ACCENT_MAP,
  SHELF_ACCENTS,
  SHELF_CAT_LABEL,
  SHELF_STATUSES,
  type ArchiveCategoryKey,
  type ShelfEntry,
} from '@/lib/shelfMeta';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/components/common/ToastProvider';
import { ShelfAmbientBackdrop } from '@/components/shelf/ShelfAmbientBackdrop';
import { ShelfCinemaFlowStage } from '@/components/shelf/ShelfCinemaFlowStage';
import { ShelfSpotlightModal } from '@/components/shelf/ShelfSpotlightModal';
import type {
  OwnerShelfItem,
  ShelfAccent,
  ShelfCategory,
  ShelfStatus,
  Visibility,
} from '@/types/api';

type ShelfViewMode = 'stage' | 'grid';

/** 原版全部网格分类配置（保留原版图标与全 7 项入口） */
const LEGACY_GRID_CATEGORIES: { key: ArchiveCategoryKey; label: string; icon: typeof Film }[] = [
  { key: 'all', label: '全部私藏', icon: Sparkles },
  { key: 'movie', label: '电影', icon: Film },
  { key: 'anime', label: '番剧', icon: Tv },
  { key: 'book', label: '书籍', icon: BookOpen },
  { key: 'game', label: '游戏', icon: Gamepad2 },
  { key: 'music', label: '音乐', icon: Music },
  { key: 'other', label: '其他', icon: Star },
];

const LEGACY_ACCENT_GRADIENTS: Record<Exclude<ShelfAccent, ''>, string> = {
  sky: 'from-sky-500 via-cyan-500 to-teal-400',
  mint: 'from-emerald-500 via-teal-500 to-cyan-500',
  peach: 'from-orange-400 via-amber-500 to-rose-400',
  violet: 'from-violet-500 via-purple-500 to-indigo-500',
  rose: 'from-rose-500 via-pink-500 to-orange-400',
  ink: 'from-slate-700 via-slate-800 to-zinc-900',
};

const LEGACY_STATUS_SHORT: Record<ShelfStatus, string> = {
  favorite: '强推',
  doing: '进行中',
  done: '已完成',
  wishlist: '想体验',
};

/**
 * 原版网格总览单卡（完整还原最初的 glass-card 卡片样式，并联动整屏背景流光）
 */
function ShelfOverviewCard({
  item,
  authenticated,
  confirmDeleteId,
  onHoverItem,
  onSetConfirmDeleteId,
  onEdit,
  onDelete,
}: {
  item: ShelfEntry;
  authenticated: boolean;
  confirmDeleteId: number | null;
  onHoverItem: (id: number) => void;
  onSetConfirmDeleteId: (id: number | null) => void;
  onEdit: (item: ShelfEntry) => void;
  onDelete: (item: ShelfEntry) => void;
}) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [item.cover_url]);

  const showCover = Boolean(item.cover_url && !imgError);
  const isHex = /^#[0-9a-f]{3,8}$/i.test(item.accent_color || '');
  const grad = !isHex
    ? (LEGACY_ACCENT_GRADIENTS[(item.accent_color || 'sky') as Exclude<ShelfAccent, ''>] ??
      LEGACY_ACCENT_GRADIENTS.sky)
    : '';
  const customGradStyle = isHex
    ? { backgroundImage: `linear-gradient(135deg, ${item.accent_color}, ${item.accent_color}bb)` }
    : undefined;

  return (
    <m.article
      layout
      whileHover={{ y: -3 }}
      transition={SPRING_SNAPPY}
      onPointerEnter={(e) => {
        if (e.pointerType === 'mouse') onHoverItem(item.id);
      }}
      className="glass-card rounded-3xl overflow-hidden flex flex-col"
    >
      {/* 顶部质感封面区（无封面或外链失效时自动回落原版渐变卡） */}
      {showCover ? (
        <div className="h-44 relative bg-surface-subtle overflow-hidden">
          <img
            src={item.cover_url}
            alt={item.title}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-black/75 via-black/30 to-transparent text-white flex items-end justify-between gap-2">
            <span className="text-xs font-mono px-2 py-0.5 rounded-md bg-white/15 backdrop-blur-md">
              {SHELF_CAT_LABEL[item.category]} · {LEGACY_STATUS_SHORT[item.status]}
            </span>
            <span className="font-mono text-xs text-amber-300">{'★'.repeat(item.rating)}</span>
          </div>
        </div>
      ) : (
        <div
          style={customGradStyle}
          className={`h-36 p-5 ${grad ? `bg-gradient-to-br ${grad}` : ''} text-white flex flex-col justify-between relative overflow-hidden`}
        >
          <div className="flex items-center justify-between text-[11px] font-mono">
            <span className="px-2 py-0.5 rounded-full bg-white/20 backdrop-blur-md">
              {SHELF_CAT_LABEL[item.category]} · {LEGACY_STATUS_SHORT[item.status]}
            </span>
            <span className="text-amber-200 tracking-wider">{'★'.repeat(item.rating)}</span>
          </div>
          <div>
            <h2 className="text-lg font-extrabold leading-snug line-clamp-2 drop-shadow-xs">
              {item.title}
            </h2>
            {item.creator && (
              <p className="text-xs text-white/80 mt-0.5 truncate">{item.creator}</p>
            )}
          </div>
        </div>
      )}

      {/* 下方短评与操作区 */}
      <div className="p-4 sm:p-5 space-y-3 flex-1 flex flex-col justify-between">
        <div className="space-y-1.5">
          {showCover && (
            <div>
              <h2 className="text-base font-bold text-ink">{item.title}</h2>
              {item.creator && <p className="text-xs text-muted">{item.creator}</p>}
            </div>
          )}
          <p className="text-xs sm:text-sm text-ink/90 leading-relaxed whitespace-pre-wrap break-words">
            {item.comment || '留白也是一种喜欢。'}
          </p>
        </div>

        <div className="pt-2.5 border-t border-dashed border-line flex items-center justify-between text-[11px] font-mono text-muted">
          <span className="inline-flex items-center gap-1.5">
            <span>{item.occurred_at.slice(0, 10)}</span>
            {item.visibility === 'private' && (
              <span className="inline-flex items-center gap-0.5 text-explore">
                <Lock className="w-3 h-3" /> 私密
              </span>
            )}
          </span>

          {authenticated && (
            <div className="flex items-center gap-2 font-sans">
              <button
                type="button"
                onClick={() => onEdit(item)}
                className="text-life hover:underline inline-flex items-center gap-0.5 cursor-pointer"
              >
                <Pencil className="w-3 h-3" /> 编辑
              </button>
              {confirmDeleteId === item.id ? (
                <span className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onDelete(item)}
                    className="px-2 py-0.5 rounded bg-explore text-white font-semibold cursor-pointer"
                  >
                    确认删除
                  </button>
                  <button
                    type="button"
                    onClick={() => onSetConfirmDeleteId(null)}
                    className="text-muted hover:text-ink cursor-pointer"
                  >
                    取消
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => onSetConfirmDeleteId(item.id)}
                  className="text-muted hover:text-explore inline-flex items-center gap-0.5 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" /> 删除
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </m.article>
  );
}

/**
 * 多元兴趣私藏架（/shelf）
 * 整屏背景流光（方案一）× 3D 空间封面流切换（方案二无拖拽）× 鼠标滑过丝滑切卡（方案三交互哲学）
 */
export default function MediaShelfPage() {
  const { authenticated, loading: authLoading } = useAuth();
  const { toast } = useToast();
  const prefersReduced = Boolean(useReducedMotion());
  const [searchParams, setSearchParams] = useSearchParams();

  const [items, setItems] = useState<ShelfEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);

  const [viewMode, setViewMode] = useState<ShelfViewMode>('stage');
  const [activeCategory, setActiveCategory] = useState<ArchiveCategoryKey>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | ShelfStatus>('all');
  const [activeItemId, setActiveItemId] = useState<number | null>(null);
  const [spotlightOpen, setSpotlightOpen] = useState(false);
  const pendingSelectIdRef = useRef<number | null>(null);

  // 站主内联 10 秒录入与编辑表单
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ShelfCategory>('movie');
  const [creator, setCreator] = useState('');
  const [itemStatus, setItemStatus] = useState<ShelfStatus>('favorite');
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [coverUrl, setCoverUrl] = useState('');
  const [accentColor, setAccentColor] = useState<Exclude<ShelfAccent, ''>>('mint');
  const [visibility, setVisibility] = useState<Visibility>('public');
  const [saving, setSaving] = useState(false);

  const loadShelf = useCallback(
    (signal?: AbortSignal) => {
      if (authLoading) return;
      setLoading(true);
      setLoadFailed(false);
      if (!authenticated) {
        clearArtworkMetricsCache();
        setItems((prev) => prev.filter((item) => item.visibility !== 'private'));
      }
      const req = authenticated ? api.getOwnerShelf() : api.getShelf({}, signal);
      req
        .then((list) => {
          if (!signal?.aborted) {
            setItems(list);
            if (pendingSelectIdRef.current !== null && list.some((i) => i.id === pendingSelectIdRef.current)) {
              setActiveItemId(pendingSelectIdRef.current);
              pendingSelectIdRef.current = null;
            }
          }
        })
        .catch(() => {
          if (!signal?.aborted) {
            setLoadFailed(true);
            if (!authenticated) setItems([]);
            toast({ tone: 'error', message: '加载私藏架失败' });
          }
        })
        .finally(() => {
          if (!signal?.aborted) setLoading(false);
        });
    },
    [authenticated, authLoading, toast],
  );

  useEffect(() => {
    if (authLoading) return;
    const controller = new AbortController();
    loadShelf(controller.signal);
    return () => controller.abort();
  }, [authLoading, loadShelf]);

  const visibleAllItems = useMemo(
    () => items.filter((it) => authenticated || it.visibility !== 'private'),
    [items, authenticated],
  );

  const filteredList = useMemo(() => {
    return visibleAllItems.filter((it) => {
      if (activeCategory !== 'all' && it.category !== activeCategory) return false;
      if (statusFilter !== 'all' && it.status !== statusFilter) return false;
      return true;
    });
  }, [visibleAllItems, activeCategory, statusFilter]);

  // 退出登录或条目消失时清理不可见的选中 ID
  useEffect(() => {
    if (pendingSelectIdRef.current !== null && activeItemId === pendingSelectIdRef.current) return;
    if (activeItemId !== null && !visibleAllItems.some((i) => i.id === activeItemId)) {
      setActiveItemId(visibleAllItems[0]?.id ?? null);
    }
  }, [visibleAllItems, activeItemId]);

  // 消费 URL 深链（?item=ID 或 ?cat=...）
  useEffect(() => {
    if (authLoading || loading || loadFailed) return;
    const rawItem = searchParams.get('item');
    const rawCat = searchParams.get('cat') as ArchiveCategoryKey | null;

    if (rawItem) {
      const targetId = Number(rawItem);
      const found = visibleAllItems.find((i) => i.id === targetId);
      if (found) {
        setViewMode('stage');
        setActiveCategory('all');
        setStatusFilter('all');
        setActiveItemId(found.id);
      } else {
        toast({ tone: 'info', message: '该私藏条目暂不可见或已移除' });
      }
      setSearchParams({}, { replace: true });
      return;
    }

    if (rawCat && ARCHIVE_CATEGORIES.some((c) => c.key === rawCat)) {
      setViewMode('stage');
      setActiveCategory(rawCat);
      setStatusFilter('all');
      const first =
        rawCat === 'all' ? visibleAllItems[0] : visibleAllItems.find((i) => i.category === rawCat);
      setActiveItemId(first?.id ?? null);
      setSearchParams({}, { replace: true });
    }
  }, [authLoading, loading, loadFailed, searchParams, visibleAllItems, setSearchParams, toast]);

  // 同步当前真正居中的作品，确保整屏背景流光与聚光灯弹层始终 100% 对齐
  const activeStageIndex = useMemo(() => {
    if (filteredList.length === 0) return 0;
    if (activeItemId !== null) {
      const idx = filteredList.findIndex((i) => i.id === activeItemId);
      if (idx >= 0) return idx;
    }
    return 0;
  }, [filteredList, activeItemId]);

  const activeStageItem = filteredList[activeStageIndex] ?? null;
  const ambientItem = activeStageItem ?? visibleAllItems[0] ?? null;
  const spotlightMetrics = useArtworkMetrics(spotlightOpen ? activeStageItem?.cover_url : null);

  useEffect(() => {
    if (spotlightOpen && !activeStageItem) {
      setSpotlightOpen(false);
    }
  }, [spotlightOpen, activeStageItem]);

  const scrollToTop = () => {
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: prefersReduced ? 'auto' : 'smooth' });
    }
  };

  const resetForm = (presetCat: ShelfCategory = 'movie') => {
    setEditingId(null);
    setTitle('');
    setCategory(presetCat);
    setCreator('');
    setItemStatus('favorite');
    setRating(5);
    setComment('');
    setCoverUrl('');
    setAccentColor('mint');
    setVisibility('public');
  };

  const openQuickAdd = (presetCat?: ShelfCategory) => {
    const fallbackCat: ShelfCategory =
      presetCat ?? (activeCategory !== 'all' ? activeCategory : 'movie');
    resetForm(fallbackCat);
    setDrawerOpen(true);
    scrollToTop();
  };

  const openEdit = (item: OwnerShelfItem | ShelfEntry) => {
    setEditingId(item.id);
    setTitle(item.title);
    setCategory(item.category);
    setCreator(item.creator);
    setItemStatus(item.status);
    setRating(item.rating);
    setComment(item.comment);
    setCoverUrl(item.cover_url);
    setAccentColor(
      item.accent_color && item.accent_color in SHELF_ACCENT_MAP
        ? (item.accent_color as Exclude<ShelfAccent, ''>)
        : 'mint',
    );
    setVisibility(item.visibility ?? 'public');
    setDrawerOpen(true);
    scrollToTop();
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        category,
        creator: creator.trim(),
        status: itemStatus,
        rating,
        comment: comment.trim(),
        cover_url: coverUrl.trim(),
        accent_color: accentColor,
        visibility,
      };
      let saved: OwnerShelfItem;
      if (editingId) {
        saved = await api.updateOwnerShelf(editingId, payload);
        setItems((prev) => prev.map((it) => (it.id === saved.id ? saved : it)));
        toast({ tone: 'success', message: `已更新「${payload.title}」` });
      } else {
        saved = await api.createOwnerShelf(payload);
        setItems((prev) => [saved, ...prev.filter((it) => it.id !== saved.id)]);
        toast({ tone: 'success', message: `已加入私藏架「${payload.title}」` });
      }
      if (activeCategory !== 'all' && saved.category !== activeCategory) {
        setActiveCategory(saved.category);
      }
      if (statusFilter !== 'all' && saved.status !== statusFilter) {
        setStatusFilter('all');
      }
      pendingSelectIdRef.current = saved.id;
      setActiveItemId(saved.id);
      resetForm(category);
      setDrawerOpen(false);
      loadShelf();
    } catch (err) {
      toast({ tone: 'error', message: err instanceof Error ? err.message : '保存失败' });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (item: ShelfEntry) => {
    try {
      const idx = filteredList.findIndex((i) => i.id === item.id);
      const nextFallback = filteredList[idx + 1] ?? filteredList[idx - 1] ?? null;

      await api.deleteOwnerShelf(item.id);
      setConfirmDeleteId(null);
      const remaining = visibleAllItems.filter((i) => i.id !== item.id);
      setItems((prev) => prev.filter((i) => i.id !== item.id));
      if (
        activeCategory !== 'all' &&
        remaining.length > 0 &&
        !remaining.some((i) => i.category === activeCategory)
      ) {
        setActiveCategory('all');
      }
      if (activeItemId === item.id) {
        setActiveItemId(nextFallback?.id ?? null);
      }
      toast({ tone: 'info', message: `已移除「${item.title}」` });
      loadShelf();
    } catch (err) {
      toast({ tone: 'error', message: err instanceof Error ? err.message : '删除失败' });
    }
  };

  const stepSpotlight = useCallback(
    (delta: 1 | -1) => {
      if (filteredList.length <= 1) return;
      const nextIdx = (activeStageIndex + delta + filteredList.length) % filteredList.length;
      const target = filteredList[nextIdx];
      if (target) setActiveItemId(target.id);
    },
    [filteredList, activeStageIndex],
  );

  return (
    <>
      {/* 方案一核心：挂载在页面容器外的整屏沉浸流光背景（离开 /shelf 自动卸载） */}
      <ShelfAmbientBackdrop item={ambientItem} />

      <m.div {...PAGE_TRANSITION} className="shelf-cinema-scope space-y-4 relative z-0">
        {/* 顶部轻量玻璃标头 */}
        <header className="flex flex-wrap items-center justify-between gap-3 px-1">
          <div className="flex items-baseline gap-3">
            <h1 className="text-[26px] sm:text-[32px] font-bold tracking-[-0.025em] text-ink leading-none">
              私藏架
            </h1>
            <span className="font-mono text-[11px] tracking-[0.16em] uppercase text-muted hidden sm:inline">
              PRIVATE COLLECTION
            </span>
          </div>

          <div className="flex items-center gap-2.5 text-xs">
            <div className="shelf-glass-panel rounded-full p-1 inline-flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => setViewMode('stage')}
                className={`min-h-[30px] px-3 py-1 rounded-full inline-flex items-center gap-1.5 cursor-pointer transition-all ${
                  viewMode === 'stage'
                    ? 'bg-ink text-canvas font-semibold shadow-xs'
                    : 'text-muted hover:text-ink'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>3D 展映幕</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`min-h-[30px] px-3 py-1 rounded-full inline-flex items-center gap-1.5 cursor-pointer transition-all ${
                  viewMode === 'grid'
                    ? 'bg-ink text-canvas font-semibold shadow-xs'
                    : 'text-muted hover:text-ink'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>全部网格</span>
              </button>
            </div>

            {authenticated && (
              <button
                type="button"
                onClick={() => {
                  if (drawerOpen && !editingId) {
                    setDrawerOpen(false);
                  } else {
                    openQuickAdd();
                  }
                }}
                className="min-h-[36px] px-3.5 py-1.5 rounded-full bg-ink text-canvas text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:opacity-90 transition-opacity shadow-sm"
              >
                {drawerOpen ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                <span>{drawerOpen ? '收起' : '记一条'}</span>
              </button>
            )}
          </div>
        </header>

        {/* 站主 10 秒快速录入 / 编辑玻璃抽屉 */}
        {authenticated && drawerOpen && (
          <form
            onSubmit={handleSave}
            className="shelf-glass-panel rounded-[22px] p-5 sm:p-6 space-y-4 shadow-[0_24px_60px_-24px_rgba(15,23,42,0.3)]"
          >
            <div className="flex items-center justify-between pb-2.5 border-b border-[var(--shelf-hairline)]">
              <h2 className="text-sm font-semibold text-ink">
                {editingId ? '编辑私藏条目' : '新增私藏条目（10 秒极速录入）'}
              </h2>
              <button
                type="button"
                onClick={() => {
                  resetForm();
                  setDrawerOpen(false);
                }}
                className="text-xs text-muted hover:text-ink cursor-pointer"
              >
                取消
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <label className="space-y-1 sm:col-span-2">
                <span className="text-muted">名称 *</span>
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="例如：星际穿越 / 艾尔登法环 / 设计心理学"
                  className="w-full rounded-xl border border-line bg-surface-solid px-3 py-2 text-ink outline-none focus:border-life"
                />
              </label>
              <label className="space-y-1">
                <span className="text-muted">分类</span>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as ShelfCategory)}
                  className="w-full rounded-xl border border-line bg-surface-solid px-3 py-2 text-ink"
                >
                  {ARCHIVE_CATEGORIES.filter((c) => c.key !== 'all').map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-muted">状态</span>
                <select
                  value={itemStatus}
                  onChange={(e) => setItemStatus(e.target.value as ShelfStatus)}
                  className="w-full rounded-xl border border-line bg-surface-solid px-3 py-2 text-ink"
                >
                  {SHELF_STATUSES.filter((s) => s.key !== 'all').map((s) => (
                    <option key={s.key} value={s.key}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <label className="space-y-1">
                <span className="text-muted">作者 / 导演 / 厂商（选填）</span>
                <input
                  value={creator}
                  onChange={(e) => setCreator(e.target.value)}
                  placeholder="选填"
                  className="w-full rounded-xl border border-line bg-surface-solid px-3 py-2 text-ink"
                />
              </label>
              <label className="space-y-1">
                <span className="text-muted">封面图链接（留空自动生成质感收藏牌）</span>
                <input
                  value={coverUrl}
                  onChange={(e) => setCoverUrl(e.target.value)}
                  placeholder="https://... 或留空"
                  className="w-full rounded-xl border border-line bg-surface-solid px-3 py-2 font-mono text-ink"
                />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-muted">星级</span>
                  <select
                    value={rating}
                    onChange={(e) => setRating(Number(e.target.value))}
                    className="w-full rounded-xl border border-line bg-surface-solid px-2.5 py-2 font-mono text-ink"
                  >
                    {[5, 4, 3, 2, 1].map((r) => (
                      <option key={r} value={r}>
                        {'★'.repeat(r)} ({r})
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-muted">可见性</span>
                  <select
                    value={visibility}
                    onChange={(e) => setVisibility(e.target.value as Visibility)}
                    className="w-full rounded-xl border border-line bg-surface-solid px-2.5 py-2 text-ink"
                  >
                    <option value="public">公开展示</option>
                    <option value="private">仅自己可见</option>
                  </select>
                </label>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 text-xs">
              <span className="text-muted">无图流光主色：</span>
              {SHELF_ACCENTS.map((a) => (
                <button
                  key={a.key}
                  type="button"
                  onClick={() => setAccentColor(a.key)}
                  title={a.label}
                  style={{ backgroundColor: a.dot }}
                  className={`w-5 h-5 rounded-full cursor-pointer transition-transform ${
                    accentColor === a.key
                      ? 'scale-115 ring-2 ring-offset-2 ring-ink'
                      : 'opacity-70 hover:opacity-100'
                  }`}
                />
              ))}
            </div>

            <textarea
              rows={3}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="写一句题辞或一段看完 / 玩完后的真实感受..."
              className="w-full rounded-xl border border-line bg-surface-solid p-3 text-xs text-ink outline-none focus:border-life leading-relaxed"
            />

            <button
              type="submit"
              disabled={saving}
              className="min-h-[38px] px-5 py-2 rounded-full bg-ink text-canvas text-xs font-medium cursor-pointer hover:opacity-90 disabled:opacity-50"
            >
              {saving ? '保存中...' : editingId ? '保存修改' : '放入私藏架'}
            </button>
          </form>
        )}

        {/* 主展示区：加载态 / 加载失败重试态 / 3D 流光展映幕 / 全部网格总览 */}
        {loading || authLoading ? (
          <div className="shelf-glass-stage rounded-[28px] h-[520px] animate-pulse" />
        ) : loadFailed && visibleAllItems.length === 0 ? (
          <div className="shelf-glass-stage rounded-[28px] px-8 py-16 text-center space-y-4">
            <h2 className="text-lg font-bold text-ink">私藏列表暂时加载失败</h2>
            <p className="text-xs sm:text-sm text-muted max-w-md mx-auto">
              请检查网络或后端服务状态后重试，不会影响你已保存的数据。
            </p>
            <button
              type="button"
              onClick={() => loadShelf()}
              className="min-h-[38px] px-4 py-1.5 rounded-full bg-ink text-canvas text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:opacity-90 transition-opacity"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>重新加载</span>
            </button>
          </div>
        ) : viewMode === 'stage' ? (
          <ShelfCinemaFlowStage
            allItems={visibleAllItems}
            filteredItems={filteredList}
            activeCategory={activeCategory}
            statusFilter={statusFilter}
            activeItemId={activeItemId}
            authenticated={authenticated}
            modalOpen={spotlightOpen}
            onChangeCategory={(nextCat) => {
              setActiveCategory(nextCat);
              if (nextCat !== 'all' && activeItemId !== null) {
                const cur = visibleAllItems.find((i) => i.id === activeItemId);
                if (cur && cur.category !== nextCat) {
                  const first = visibleAllItems.find((i) => i.category === nextCat);
                  setActiveItemId(first?.id ?? null);
                }
              }
            }}
            onChangeStatus={setStatusFilter}
            onSelectItemId={setActiveItemId}
            onOpenSpotlight={(item) => {
              setActiveItemId(item.id);
              setSpotlightOpen(true);
            }}
            onEdit={openEdit}
            onDelete={handleDelete}
            onQuickAdd={openQuickAdd}
          />
        ) : (
          <div className="space-y-5">
            {/* 原版分类与状态筛选栏（带共享 layoutId 滑动底板） */}
            <div className="glass-card rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-1">
                {LEGACY_GRID_CATEGORIES.map(({ key, label, icon: Icon }) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setActiveCategory(key)}
                    className="relative px-3 py-1.5 rounded-xl inline-flex items-center gap-1.5 font-medium cursor-pointer"
                  >
                    {activeCategory === key && (
                      <m.span
                        layoutId="shelf-cat-pill"
                        transition={SPRING_SNAPPY}
                        className="absolute inset-0 rounded-xl bg-ink"
                      />
                    )}
                    <span
                      className={`relative z-10 inline-flex items-center gap-1.5 ${
                        activeCategory === key ? 'text-canvas font-semibold' : 'text-muted hover:text-ink'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" /> {label}
                    </span>
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {SHELF_STATUSES.map((s) => (
                  <button
                    key={s.key}
                    type="button"
                    onClick={() => setStatusFilter(s.key)}
                    className={`px-2.5 py-1 rounded-full border cursor-pointer transition-colors ${
                      statusFilter === s.key
                        ? 'bg-life-soft border-life/30 text-life font-semibold'
                        : 'border-line bg-surface-solid text-muted hover:text-ink'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredList.length === 0 ? (
              <div className="glass-card rounded-3xl p-12 text-center space-y-3">
                <p className="text-sm text-muted">当前筛选下还没有私藏记录。</p>
                {(activeCategory !== 'all' || statusFilter !== 'all') && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveCategory('all');
                      setStatusFilter('all');
                    }}
                    className="px-4 py-1.5 rounded-xl bg-ink text-canvas text-xs font-semibold cursor-pointer"
                  >
                    查看全部私藏
                  </button>
                )}
              </div>
            ) : (
              <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 items-start">
                {filteredList.map((item) => (
                  <ShelfOverviewCard
                    key={item.id}
                    item={item}
                    authenticated={authenticated}
                    confirmDeleteId={confirmDeleteId}
                    onHoverItem={setActiveItemId}
                    onSetConfirmDeleteId={setConfirmDeleteId}
                    onEdit={openEdit}
                    onDelete={(target) => void handleDelete(target)}
                  />
                ))}
              </section>
            )}
          </div>
        )}
      </m.div>

      {/* 居中主卡点击展开的玻璃聚光灯细读弹层 */}
      <ShelfSpotlightModal
        item={spotlightOpen ? activeStageItem : null}
        metrics={spotlightMetrics}
        index={activeStageIndex}
        total={filteredList.length}
        authenticated={authenticated}
        onClose={() => setSpotlightOpen(false)}
        onPrev={() => stepSpotlight(-1)}
        onNext={() => stepSpotlight(1)}
        onEdit={openEdit}
        onDelete={handleDelete}
      />
    </>
  );
}
