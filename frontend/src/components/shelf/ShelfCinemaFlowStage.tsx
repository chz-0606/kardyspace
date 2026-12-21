import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { m, useReducedMotion } from 'motion/react';
import {
  ChevronLeft,
  ChevronRight,
  Lock,
  Maximize2,
  Pencil,
  Plus,
  Sparkles,
  Star,
  Trash2,
} from 'lucide-react';
import {
  getCategoryCoverFrame,
  getCategoryDockWidth,
  isShortEpigraph,
  type CategoryFrameSpec,
} from '@/lib/shelfLayout';
import {
  ARCHIVE_CATEGORIES,
  formatDockTitle,
  resolveMutedSwatch,
  SHELF_CAT_LABEL,
  SHELF_STATUS_LABEL,
  SHELF_STATUSES,
  type ArchiveCategoryKey,
  type ShelfEntry,
} from '@/lib/shelfMeta';
import type { ShelfCategory, ShelfStatus } from '@/types/api';

interface ShelfCinemaFlowStageProps {
  allItems: ShelfEntry[];
  filteredItems: ShelfEntry[];
  activeCategory: ArchiveCategoryKey;
  statusFilter: 'all' | ShelfStatus;
  activeItemId: number | null;
  authenticated: boolean;
  modalOpen: boolean;
  onChangeCategory: (category: ArchiveCategoryKey) => void;
  onChangeStatus: (status: 'all' | ShelfStatus) => void;
  onSelectItemId: (id: number) => void;
  onOpenSpotlight: (item: ShelfEntry) => void;
  onEdit: (item: ShelfEntry) => void;
  onDelete: (item: ShelfEntry) => Promise<void> | void;
  onQuickAdd: (category?: ShelfCategory) => void;
}

/** 3D 舞台单卡：居中卡采用 1:1 原生零缩放渲染保证图片与「细读」徽章如视网膜般锐利，侧身卡独立透视景深 */
function CoverFlowCard({
  item,
  frame,
  offset,
  step1,
  step2,
  sideHovered,
  prefersReduced,
  onSidePointerEnter,
  onSidePointerMove,
  onSidePointerLeave,
  onCenterPointerEnter,
  onClick,
}: {
  item: ShelfEntry;
  frame: CategoryFrameSpec;
  offset: number;
  step1: number;
  step2: number;
  sideHovered: boolean;
  prefersReduced: boolean;
  onSidePointerEnter: (e: React.PointerEvent<HTMLButtonElement>) => void;
  onSidePointerMove: (e: React.PointerEvent<HTMLButtonElement>) => void;
  onSidePointerLeave: () => void;
  onCenterPointerEnter: () => void;
  onClick: (e: React.MouseEvent<HTMLButtonElement>) => void;
}) {
  const innerRef = useRef<HTMLDivElement>(null);
  const sheenRef = useRef<HTMLDivElement>(null);
  const tiltRafRef = useRef(0);
  const [imgError, setImgError] = useState(false);

  const isCenter = offset === 0;
  const abs = Math.abs(offset);
  const sign = Math.sign(offset);
  const swatch = resolveMutedSwatch(item.accent_color);

  useEffect(() => {
    setImgError(false);
  }, [item.cover_url]);

  useEffect(() => {
    if (isCenter) return;
    if (tiltRafRef.current) cancelAnimationFrame(tiltRafRef.current);
    if (innerRef.current) innerRef.current.style.transform = '';
    if (sheenRef.current) sheenRef.current.style.opacity = '0';
  }, [isCenter]);

  useEffect(() => {
    return () => {
      if (tiltRafRef.current) cancelAnimationFrame(tiltRafRef.current);
    };
  }, []);

  const handleCenterMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!isCenter || prefersReduced || e.pointerType !== 'mouse') return;
    const el = innerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const px = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const py = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    const rotY = (px - 0.5) * 9;
    const rotX = (0.5 - py) * 7;

    if (tiltRafRef.current) cancelAnimationFrame(tiltRafRef.current);
    tiltRafRef.current = requestAnimationFrame(() => {
      if (innerRef.current) {
        // 保持 1:1 scale 避免 Chromium 放大位图导致细读文字发糊
        innerRef.current.style.transform = `perspective(1200px) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg)`;
      }
      if (sheenRef.current) {
        sheenRef.current.style.opacity = '1';
        sheenRef.current.style.background = `radial-gradient(circle at ${(px * 100).toFixed(1)}% ${(py * 100).toFixed(1)}%, rgba(255,255,255,0.42), transparent 56%)`;
      }
    });
  };

  const handleCenterLeave = () => {
    if (tiltRafRef.current) cancelAnimationFrame(tiltRafRef.current);
    if (innerRef.current) innerRef.current.style.transform = '';
    if (sheenRef.current) sheenRef.current.style.opacity = '0';
  };

  // 居中主卡保持纯 1:1 像素对齐（零 translateZ 透视拉伸与零 scale 位图糊）；侧身卡独立透视实现真 3D 景深
  let transform: string;
  let opacity: number;
  let zIndex: number;
  let filter: string;
  let pointerEvents: 'auto' | 'none' = 'auto';

  if (isCenter) {
    transform = 'translate(-50%, -50%)';
    opacity = 1;
    zIndex = 30;
    filter = 'none';
  } else {
    const x = sign * (step1 + (abs - 1) * step2);
    const rotY = -sign * Math.min(44, 34 + (abs - 1) * 5);
    const baseScales = [1, 0.80, 0.67, 0.56, 0.48];
    const scale = baseScales[Math.min(abs, baseScales.length - 1)];
    const liftY = sideHovered && abs <= 3 ? -8 : 0;
    const hoverScale = sideHovered && abs <= 3 ? scale + 0.035 : scale;
    transform = `translate(-50%, -50%) translateX(${Math.round(x)}px) translateY(${liftY}px) perspective(1150px) rotateY(${rotY}deg) scale(${hoverScale.toFixed(3)})`;
    opacity = abs > 3 ? 0 : Math.max(0.28, 0.84 - (abs - 1) * 0.25);
    zIndex = 24 - abs;
    filter = sideHovered ? 'brightness(0.99)' : 'brightness(0.85)';
    if (abs > 3) pointerEvents = 'none';
  }

  const showImage = Boolean(item.cover_url?.trim() && !imgError);

  return (
    <button
      type="button"
      data-center={isCenter ? 'true' : 'false'}
      data-side-hover={!isCenter && sideHovered ? 'true' : 'false'}
      aria-label={isCenter ? `展开细读《${item.title}》` : `切换到《${item.title}》`}
      aria-current={isCenter ? 'true' : undefined}
      tabIndex={abs > 3 ? -1 : 0}
      onClick={onClick}
      onPointerEnter={(e) => {
        if (isCenter) onCenterPointerEnter();
        else onSidePointerEnter(e);
      }}
      onPointerMove={(e) => {
        if (isCenter) handleCenterMove(e);
        else onSidePointerMove(e);
      }}
      onPointerLeave={() => {
        if (isCenter) handleCenterLeave();
        else onSidePointerLeave();
      }}
      style={{
        width: frame.width,
        transform,
        opacity,
        zIndex,
        filter,
        pointerEvents,
      }}
      className="shelf-cf-card rounded-[18px] cursor-pointer focus-visible:ring-2 focus-visible:ring-life focus-visible:ring-offset-2 text-left group"
    >
      {/* 卡片底部随封面色调变化的透明彩色柔光阴影（仅近景 ±2 张启用，保证 60fps 流畅） */}
      {abs <= 2 && (
        <div aria-hidden="true" className="shelf-card-aura overflow-hidden">
          {showImage ? (
            <img
              src={item.cover_url}
              alt=""
              referrerPolicy="no-referrer"
              decoding="async"
              draggable={false}
              className="w-full h-full object-cover object-center select-none pointer-events-none"
            />
          ) : (
            <div
              className="w-full h-full"
              style={{
                background: `radial-gradient(circle at 50% 45%, ${swatch.glowA}, ${swatch.glowB})`,
              }}
            />
          )}
        </div>
      )}

      {/* 3.5px 透明折射玻璃倒角外框 */}
      <div ref={innerRef} className="shelf-cf-inner">
        <div
          style={{ aspectRatio: frame.aspectCss }}
          className="shelf-cf-media w-full bg-slate-900/90 dark:bg-slate-950/95"
        >
          {showImage ? (
            <img
              src={item.cover_url}
              alt={item.title}
              referrerPolicy="no-referrer"
              decoding="async"
              draggable={false}
              onError={() => setImgError(true)}
              className="block w-full h-full object-cover object-center select-none pointer-events-none"
            />
          ) : (
            <div
              className="w-full h-full p-5 flex flex-col justify-between text-ink relative overflow-hidden bg-surface-solid"
              style={{
                backgroundImage: `radial-gradient(circle at 82% 18%, ${swatch.glowA}, transparent 62%), radial-gradient(circle at 18% 88%, ${swatch.glowB}, transparent 64%)`,
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="w-7 h-1 rounded-full" style={{ backgroundColor: swatch.ink }} />
                <span className="font-mono text-[10px] tracking-[0.14em] uppercase text-muted">
                  {SHELF_CAT_LABEL[item.category]}
                </span>
              </div>

              <div className="space-y-1.5 my-auto py-3">
                <div className="text-lg sm:text-xl font-bold tracking-tight leading-snug line-clamp-3 break-words">
                  {item.title}
                </div>
                {item.creator && <div className="text-xs text-muted truncate">{item.creator}</div>}
              </div>

              <div className="flex items-center justify-between text-[11px] font-mono text-muted">
                <span className="text-[var(--shelf-gold)] tracking-wider">
                  {'★'.repeat(item.rating)}
                </span>
                <span>{item.occurred_at.slice(0, 10)}</span>
              </div>
            </div>
          )}

          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-br from-white/24 via-transparent to-black/18 opacity-65"
          />

          <div
            ref={sheenRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-200 mix-blend-overlay"
          />

          {!isCenter && <div aria-hidden="true" className="shelf-card-foil" />}

          {isCenter && (
            <div className="pointer-events-none absolute bottom-3 right-3 opacity-0 group-hover:opacity-100 transition-opacity duration-200 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-950/82 text-white text-xs leading-none font-medium border border-white/25 shadow-[0_6px_18px_-4px_rgba(0,0,0,0.65)]">
              <Maximize2 className="w-3.5 h-3.5 shrink-0" />
              <span>细读</span>
            </div>
          )}
        </div>
      </div>
    </button>
  );
}

/** 底部磁吸 Dock 单卡（按分类统一缩略图宽 + 滑过即切 + 高斯放大） */
function MagneticDockItem({
  item,
  active,
  registerRef,
  onHoverSelect,
  onClickSelect,
}: {
  item: ShelfEntry;
  active: boolean;
  registerRef: (el: HTMLButtonElement | null) => void;
  onHoverSelect: () => void;
  onClickSelect: () => void;
}) {
  const [imgError, setImgError] = useState(false);
  const swatch = resolveMutedSwatch(item.accent_color);

  useEffect(() => {
    setImgError(false);
  }, [item.cover_url]);

  const thumbWidth = getCategoryDockWidth(item.category);
  const showImage = Boolean(item.cover_url?.trim() && !imgError);

  return (
    <button
      ref={registerRef}
      type="button"
      onPointerEnter={(e) => {
        if (e.pointerType === 'mouse') onHoverSelect();
      }}
      onClick={onClickSelect}
      aria-label={`切换到《${item.title}》`}
      aria-current={active ? 'true' : undefined}
      style={{ transformOrigin: 'bottom center' }}
      className="shrink-0 flex flex-col items-center gap-1 cursor-pointer rounded-xl px-0.5 transition-transform duration-180 ease-out will-change-transform focus-visible:ring-2 focus-visible:ring-life focus-visible:ring-offset-1 group"
    >
      <span className="relative block">
        {active && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-1 -bottom-1.5 h-4 rounded-full blur-[9px] opacity-65 dark:opacity-75"
            style={{ background: swatch.glowA }}
          />
        )}
        <span
          style={{ width: thumbWidth, height: 48 }}
          className={`relative block rounded-[11px] overflow-hidden border-2 transition-all duration-240 ${
            active
              ? 'border-life shadow-[0_10px_24px_-8px_rgba(11,122,108,0.58)] dark:shadow-[0_10px_26px_-8px_rgba(45,212,191,0.52)]'
              : 'border-white/55 dark:border-white/15 shadow-[0_8px_18px_-10px_rgba(15,23,42,0.34)] group-hover:border-white/85 dark:group-hover:border-white/32'
          }`}
        >
          {showImage ? (
            <img
              src={item.cover_url}
              alt=""
              loading="lazy"
              referrerPolicy="no-referrer"
              draggable={false}
              onError={() => setImgError(true)}
              className="w-full h-full object-cover block select-none pointer-events-none"
            />
          ) : (
            <span
              className="w-full h-full flex items-center justify-center text-[10px] font-semibold text-ink px-1"
              style={{
                background: `linear-gradient(135deg, ${swatch.glowA}, ${swatch.glowB})`,
              }}
            >
              {SHELF_CAT_LABEL[item.category]}
            </span>
          )}
        </span>
      </span>

      <span
        className={`text-[11px] leading-4 h-4 max-w-[92px] truncate font-semibold transition-colors duration-200 ${
          active ? 'text-ink' : 'text-muted group-hover:text-ink'
        }`}
      >
        {formatDockTitle(item.title)}
      </span>

      <span
        className={`w-1.5 h-1.5 rounded-full bg-life transition-all duration-220 ${
          active ? 'opacity-100 scale-100' : 'opacity-0 scale-50'
        }`}
      />
    </button>
  );
}

/**
 * 三合一核心舞台：整屏背景流光（方案一）× 3D 空间封面流（方案二无拖拽）× 鼠标滑过丝滑切卡（方案三交互哲学）
 */
export function ShelfCinemaFlowStage({
  allItems,
  filteredItems,
  activeCategory,
  statusFilter,
  activeItemId,
  authenticated,
  modalOpen,
  onChangeCategory,
  onChangeStatus,
  onSelectItemId,
  onOpenSpotlight,
  onEdit,
  onDelete,
  onQuickAdd,
}: ShelfCinemaFlowStageProps) {
  const prefersReduced = Boolean(useReducedMotion());

  // 回调 ref 确保空筛选恢复后 ResizeObserver 始终重新挂载
  const [viewportEl, setViewportEl] = useState<HTMLDivElement | null>(null);
  const dockRef = useRef<HTMLDivElement>(null);
  const dockBtnRefs = useRef<Map<number, HTMLButtonElement>>(new Map());
  const dockRafRef = useRef(0);
  const pointerInDockRef = useRef(false);

  const [stageWidth, setStageWidth] = useState(1060);
  const [hoveredSideId, setHoveredSideId] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  // 统一防乒乓状态机：所有切卡入口（侧卡、Dock、按钮、键盘）共用同一锁，锁期内若用户真实滑入另一侧卡会在锁满时无缝衔接
  const pointerPosRef = useRef({ x: -9999, y: -9999 });
  const cardSwitchLockRef = useRef({ until: 0, anchorX: -9999, anchorY: -9999 });
  const hoverIntentRef = useRef<{ id: number; timer: number } | null>(null);
  const hoveredSideIdRef = useRef<number | null>(null);

  const clearHoverIntent = useCallback(() => {
    if (hoverIntentRef.current !== null) {
      window.clearTimeout(hoverIntentRef.current.timer);
      hoverIntentRef.current = null;
    }
  }, []);

  const armSwitchLock = useCallback((durationMs: number, anchor?: { x: number; y: number }) => {
    const pos = anchor ?? pointerPosRef.current;
    cardSwitchLockRef.current = {
      until: performance.now() + durationMs,
      anchorX: pos.x,
      anchorY: pos.y,
    };
  }, []);

  const resetSideLock = useCallback(() => {
    cardSwitchLockRef.current = { until: 0, anchorX: -9999, anchorY: -9999 };
  }, []);

  useEffect(() => {
    if (!viewportEl || typeof ResizeObserver === 'undefined') return;
    const update = () => {
      const w = viewportEl.clientWidth;
      if (w > 0) setStageWidth(w);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(viewportEl);
    return () => ro.disconnect();
  }, [viewportEl]);

  useEffect(() => {
    return () => {
      clearHoverIntent();
      if (dockRafRef.current) cancelAnimationFrame(dockRafRef.current);
    };
  }, [clearHoverIntent]);

  // 始终保留所有有作品的分类，且若通过深链主动选中了空分类也一并展示以免入口消失
  const visibleCategories = useMemo(() => {
    const counts = new Map<ArchiveCategoryKey, number>();
    counts.set('all', allItems.length);
    for (const item of allItems) {
      counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
    }
    return ARCHIVE_CATEGORIES.filter(
      (c) => c.key === 'all' || (counts.get(c.key) ?? 0) > 0 || c.key === activeCategory,
    ).map((c) => ({ ...c, count: counts.get(c.key) ?? 0 }));
  }, [allItems, activeCategory]);

  const emptyCategories = useMemo(() => {
    const used = new Set(allItems.map((i) => i.category));
    return ARCHIVE_CATEGORIES.filter(
      (c) => c.key !== 'all' && !used.has(c.key as ShelfCategory) && c.key !== activeCategory,
    );
  }, [allItems, activeCategory]);

  const count = filteredItems.length;
  const activeIdx = useMemo(() => {
    if (count === 0) return 0;
    if (activeItemId !== null) {
      const idx = filteredItems.findIndex((i) => i.id === activeItemId);
      if (idx >= 0) return idx;
    }
    return 0;
  }, [filteredItems, activeItemId, count]);

  const activeItem = count > 0 ? filteredItems[activeIdx] : null;

  useEffect(() => {
    setConfirmDeleteId(null);
    setHoveredSideId(null);
    hoveredSideIdRef.current = null;
    clearHoverIntent();
  }, [activeItem?.id, activeCategory, statusFilter, clearHoverIntent]);

  // 仅横向滚动 Dock 容器自身（绝不使用 scrollIntoView 带动整个浏览器页面垂直跳动）
  useEffect(() => {
    if (!activeItem || pointerInDockRef.current) return;
    const dockEl = dockRef.current;
    const btn = dockBtnRefs.current.get(activeItem.id);
    if (!dockEl || !btn || dockEl.scrollWidth <= dockEl.clientWidth + 2) return;

    const btnLeft = btn.offsetLeft;
    const btnRight = btnLeft + btn.offsetWidth;
    const viewLeft = dockEl.scrollLeft;
    const viewRight = viewLeft + dockEl.clientWidth;

    if (btnLeft < viewLeft + 24 || btnRight > viewRight - 24) {
      const targetLeft = Math.max(0, btnLeft - (dockEl.clientWidth - btn.offsetWidth) / 2);
      dockEl.scrollTo({
        left: targetLeft,
        behavior: prefersReduced ? 'auto' : 'smooth',
      });
    }
  }, [activeItem, prefersReduced]);

  const stepBy = useCallback(
    (delta: 1 | -1) => {
      if (count <= 1) return;
      clearHoverIntent();
      setHoveredSideId(null);
      hoveredSideIdRef.current = null;
      // 键盘或按钮切换也上锁，防止滑入静止光标下方的旧卡片误触发切回
      armSwitchLock(420);
      const nextIdx = (activeIdx + delta + count) % count;
      onSelectItemId(filteredItems[nextIdx].id);
    },
    [count, activeIdx, filteredItems, clearHoverIntent, armSwitchLock, onSelectItemId],
  );

  // 键盘 ← / → 切换（避开输入框、组合键与弹窗）
  useEffect(() => {
    if (modalOpen || count <= 1) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (document.querySelector('[role="dialog"]')) return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        stepBy(1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        stepBy(-1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen, count, stepBy]);

  // 侧身牌丝滑切卡：静止光标绝不误触 + 锁期内若真实移动到新侧卡则自动在锁满时衔接切过去（绝不吞意图）
  const scheduleSideHoverSwitch = useCallback(
    (targetId: number, clientX: number, clientY: number) => {
      const lock = cardSwitchLockRef.current;
      const movedDist = Math.hypot(clientX - lock.anchorX, clientY - lock.anchorY);
      if (movedDist < 22) return;

      if (hoverIntentRef.current?.id === targetId) return;
      clearHoverIntent();

      const remainingLock = Math.max(0, lock.until - performance.now());
      const delay = Math.max(68, remainingLock);

      const timer = window.setTimeout(() => {
        hoverIntentRef.current = null;
        if (hoveredSideIdRef.current !== targetId) return;
        const latestDist = Math.hypot(
          pointerPosRef.current.x - cardSwitchLockRef.current.anchorX,
          pointerPosRef.current.y - cardSwitchLockRef.current.anchorY,
        );
        if (latestDist < 22) return;
        armSwitchLock(360, pointerPosRef.current);
        setHoveredSideId(null);
        hoveredSideIdRef.current = null;
        onSelectItemId(targetId);
      }, delay);

      hoverIntentRef.current = { id: targetId, timer };
    },
    [clearHoverIntent, armSwitchLock, onSelectItemId],
  );

  // 底部磁吸 Dock 高斯放大（控制总上抬 ~16px < 24px 顶部留白，永远不裁切）
  const handleDockPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (prefersReduced || e.pointerType !== 'mouse') return;
    const mouseX = e.clientX;
    if (dockRafRef.current) cancelAnimationFrame(dockRafRef.current);
    dockRafRef.current = requestAnimationFrame(() => {
      dockBtnRefs.current.forEach((btn) => {
        const rect = btn.getBoundingClientRect();
        const centerX = rect.left + rect.width / 2;
        const dist = Math.abs(mouseX - centerX);
        const influence = Math.max(0, 1 - dist / 175);
        const smooth = Math.cos(((1 - influence) * Math.PI) / 2);
        const scale = 1 + smooth * 0.16;
        const lift = -smooth * 8;
        btn.style.transform = `translateY(${lift.toFixed(1)}px) scale(${scale.toFixed(3)})`;
      });
    });
  };

  const resetDockMagnify = () => {
    if (dockRafRef.current) cancelAnimationFrame(dockRafRef.current);
    dockBtnRefs.current.forEach((btn) => {
      btn.style.transform = '';
    });
  };

  // 动态计算 3D Cover Flow 景深间距（按当前居中卡分类宽度微调，确保不压住相邻侧身牌）
  const centerCardWidth = activeItem
    ? getCategoryCoverFrame(activeItem.category, stageWidth).width
    : 224;
  const baseStep1 = Math.min(278, Math.max(134, stageWidth * 0.262));
  const widthAdjust =
    stageWidth >= 760
      ? centerCardWidth > 350
        ? 26
        : centerCardWidth <= 205
          ? -32
          : 0
      : 0;
  const step1 = Math.max(122, baseStep1 + widthAdjust);
  const step2 = Math.min(156, Math.max(80, stageWidth * 0.15));

  const windowedCards = useMemo(() => {
    return filteredItems
      .map((item, idx) => ({ item, idx, offset: idx - activeIdx }))
      .filter(({ offset }) => Math.abs(offset) <= 4);
  }, [filteredItems, activeIdx]);

  if (allItems.length === 0) {
    return (
      <div className="shelf-glass-stage rounded-[28px] px-8 py-16 text-center space-y-5">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-life-soft text-life text-xs font-mono">
          <Sparkles className="w-3.5 h-3.5" /> KARDY PRIVATE COLLECTION
        </div>
        <div className="space-y-2">
          <h2 className="text-xl sm:text-2xl font-bold text-ink">私藏架还没有放入作品</h2>
          <p className="text-sm text-muted max-w-md mx-auto leading-relaxed">
            {authenticated
              ? '点选任意分类，花 10 秒记下第一部值得回看的电影、番剧、书籍或游戏，背景流光会自动点亮。'
              : '站主还没有公开私藏记录，敬请期待。'}
          </p>
        </div>
        {authenticated && (
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {ARCHIVE_CATEGORIES.slice(1).map((c) => (
              <button
                key={c.key}
                type="button"
                onClick={() => onQuickAdd(c.key as ShelfCategory)}
                className="min-h-[38px] px-4 py-1.5 rounded-xl border border-line bg-surface-solid/80 hover:border-life text-xs font-medium text-ink inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Plus className="w-3.5 h-3.5 text-life" />
                <span>收录{c.label}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <section className="shelf-glass-stage rounded-[28px] px-4 sm:px-7 pt-3.5 sm:pt-4 pb-4 sm:pb-5 space-y-3 overflow-hidden">
      {/* ==================== 1. 顶部透明筛选与序数条 ==================== */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 pb-2.5 border-b border-[var(--shelf-hairline)]">
        <div className="flex flex-wrap items-center gap-1.5">
          {visibleCategories.map((c) => {
            const selected = activeCategory === c.key;
            return (
              <button
                key={c.key}
                type="button"
                onClick={() => onChangeCategory(c.key)}
                className={`min-h-[30px] px-3 py-1 rounded-full text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-all ${
                  selected
                    ? 'bg-ink text-canvas shadow-sm'
                    : 'bg-surface-solid/55 dark:bg-white/6 text-muted hover:text-ink hover:bg-surface-solid/90 dark:hover:bg-white/12 border border-[var(--shelf-hairline)]'
                }`}
              >
                <span>{c.label}</span>
                <span className="font-mono text-[10px] opacity-75 tabular-nums">
                  {String(c.count).padStart(2, '0')}
                </span>
              </button>
            );
          })}

          {authenticated && emptyCategories.length > 0 && (
            <div className="hidden md:inline-flex items-center gap-1 pl-1.5 ml-0.5 border-l border-[var(--shelf-hairline)]">
              {emptyCategories.slice(0, 3).map((c) => (
                <button
                  key={c.key}
                  type="button"
                  onClick={() => onQuickAdd(c.key as ShelfCategory)}
                  title={`新增${c.label}`}
                  className="px-2 py-1 rounded-full text-[11px] text-muted hover:text-life inline-flex items-center gap-0.5 cursor-pointer transition-colors"
                >
                  <Plus className="w-3 h-3" />
                  <span>{c.label}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 sm:gap-3 text-[11px] max-w-full">
          <div className="shelf-no-scrollbar flex items-center gap-1 overflow-x-auto whitespace-nowrap py-0.5">
            {SHELF_STATUSES.map((s) => {
              const active = statusFilter === s.key;
              return (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => onChangeStatus(s.key)}
                  className={`shrink-0 px-2.5 py-1 rounded-full cursor-pointer transition-colors ${
                    active
                      ? 'bg-life-soft text-life font-semibold border border-life/30'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  {s.label}
                </button>
              );
            })}
          </div>

          {activeItem && (
            <span className="hidden sm:inline-flex shrink-0 items-center gap-1.5 px-2.5 py-1 rounded-full shelf-glass-panel font-mono text-[11px] text-ink tabular-nums">
              <span>
                {String(activeIdx + 1).padStart(2, '0')} / {String(count).padStart(2, '0')}
              </span>
              <span className="opacity-35">·</span>
              <span>{SHELF_CAT_LABEL[activeItem.category]}</span>
            </span>
          )}
        </div>
      </div>

      {/* 当前筛选为空 */}
      {count === 0 || !activeItem ? (
        <div className="py-16 text-center space-y-3">
          <p className="text-sm text-muted">当前分类或状态下还没有私藏记录。</p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => {
                onChangeCategory('all');
                onChangeStatus('all');
              }}
              className="min-h-[36px] px-4 py-1.5 rounded-full bg-ink text-canvas text-xs font-medium cursor-pointer hover:opacity-90 transition-opacity"
            >
              查看全部私藏
            </button>
            {authenticated && activeCategory !== 'all' && (
              <button
                type="button"
                onClick={() => onQuickAdd(activeCategory as ShelfCategory)}
                className="min-h-[36px] px-4 py-1.5 rounded-full border border-line bg-surface-solid/80 hover:border-life text-xs font-medium text-ink inline-flex items-center gap-1 cursor-pointer transition-colors"
              >
                <Plus className="w-3.5 h-3.5 text-life" />
                <span>收录{SHELF_CAT_LABEL[activeCategory as ShelfCategory]}</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <>
          {/* ==================== 2. 3D 空间封面流主舞台（全正 Z 景深，无拖拽，滑过即丝滑流转） ==================== */}
          <div
            ref={setViewportEl}
            onPointerMove={(e) => {
              if (e.pointerType === 'mouse') {
                pointerPosRef.current = { x: e.clientX, y: e.clientY };
              }
            }}
            onPointerLeave={() => {
              clearHoverIntent();
              setHoveredSideId(null);
              hoveredSideIdRef.current = null;
              resetSideLock();
            }}
            className="shelf-cf-viewport relative h-[276px] sm:h-[316px] w-full flex items-center justify-center select-none"
          >
            {/* 舞台下方极柔和的透明接触地面光影 */}
            <div
              aria-hidden="true"
              className="shelf-floor-glow pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 w-[56%] max-w-[520px] h-10 rounded-full blur-xl"
            />
            <div className="shelf-cf-track pointer-events-none relative w-full h-full">
              {windowedCards.map(({ item, offset }) => {
                const frame = getCategoryCoverFrame(item.category, stageWidth);
                return (
                  <CoverFlowCard
                    key={item.id}
                    item={item}
                    frame={frame}
                    offset={offset}
                    step1={step1}
                    step2={step2}
                    sideHovered={hoveredSideId === item.id}
                    prefersReduced={prefersReduced}
                    onCenterPointerEnter={() => {
                      clearHoverIntent();
                      setHoveredSideId(null);
                      hoveredSideIdRef.current = null;
                    }}
                    onSidePointerEnter={(e) => {
                      if (e.pointerType !== 'mouse') return;
                      pointerPosRef.current = { x: e.clientX, y: e.clientY };
                      setHoveredSideId(item.id);
                      hoveredSideIdRef.current = item.id;
                      scheduleSideHoverSwitch(item.id, e.clientX, e.clientY);
                    }}
                    onSidePointerMove={(e) => {
                      if (e.pointerType !== 'mouse') return;
                      pointerPosRef.current = { x: e.clientX, y: e.clientY };
                      if (hoveredSideIdRef.current !== item.id) {
                        setHoveredSideId(item.id);
                        hoveredSideIdRef.current = item.id;
                      }
                      scheduleSideHoverSwitch(item.id, e.clientX, e.clientY);
                    }}
                    onSidePointerLeave={() => {
                      if (hoveredSideIdRef.current === item.id) {
                        setHoveredSideId(null);
                        hoveredSideIdRef.current = null;
                      }
                      if (hoverIntentRef.current?.id === item.id) clearHoverIntent();
                    }}
                    onClick={(e) => {
                      if (offset === 0) {
                        onOpenSpotlight(item);
                      } else {
                        clearHoverIntent();
                        setHoveredSideId(null);
                        hoveredSideIdRef.current = null;
                        armSwitchLock(360, { x: e.clientX, y: e.clientY });
                        onSelectItemId(item.id);
                      }
                    }}
                  />
                );
              })}
            </div>
          </div>

          {/* ==================== 3. 悬浮玻璃作品解读栏 ==================== */}
          <div className="max-w-[780px] mx-auto shelf-glass-panel rounded-[20px] px-3.5 sm:px-5 py-3 flex items-center justify-between gap-3 sm:gap-5">
            <button
              type="button"
              disabled={count <= 1}
              onClick={() => stepBy(-1)}
              aria-label="上一部作品"
              className="w-9 h-9 rounded-full border border-white/65 dark:border-white/14 bg-white/70 dark:bg-white/8 hover:border-life text-ink inline-flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-30 disabled:cursor-default transition-all hover:scale-105 shadow-[0_6px_16px_-8px_rgba(15,23,42,0.28)]"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <m.div
              key={activeItem.id}
              initial={prefersReduced ? false : { opacity: 0.32, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className="flex-1 min-w-0 text-center space-y-1"
            >
              <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-0.5">
                <h2
                  title={activeItem.title}
                  className="text-lg sm:text-[20px] font-bold tracking-tight text-ink leading-snug truncate max-w-full"
                >
                  {activeItem.title}
                </h2>
                <span
                  aria-label={`评分 ${activeItem.rating} 星`}
                  className="inline-flex items-center gap-0.5 text-[var(--shelf-gold)] shrink-0"
                >
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Star
                      key={i}
                      className={`w-3.5 h-3.5 ${i < activeItem.rating ? 'fill-current' : 'opacity-20'}`}
                    />
                  ))}
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-surface-solid/75 dark:bg-white/10 border border-[var(--shelf-hairline)] text-ink shrink-0">
                  {SHELF_STATUS_LABEL[activeItem.status]}
                </span>
                {activeItem.visibility === 'private' && (
                  <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-medium shrink-0">
                    <Lock className="w-2.5 h-2.5" /> 私密
                  </span>
                )}
              </div>

              <div className="text-xs text-muted truncate">
                {activeItem.creator && (
                  <>
                    <span>{activeItem.creator}</span>
                    <span className="mx-1.5 opacity-40">·</span>
                  </>
                )}
                <span className="font-mono tabular-nums">{activeItem.occurred_at.slice(0, 10)}</span>
              </div>

              <div className="min-h-[38px] flex items-center justify-center px-1">
                {activeItem.comment.trim() ? (
                  isShortEpigraph(activeItem.comment) ? (
                    <p className="font-serif text-lg sm:text-[19px] font-semibold text-ink tracking-tight line-clamp-1">
                      “{activeItem.comment.trim()}”
                    </p>
                  ) : (
                    <p className="text-xs sm:text-[13px] text-muted leading-[1.62] line-clamp-2 max-w-[46em] break-words">
                      {activeItem.comment.trim()}
                    </p>
                  )
                ) : (
                  <p className="text-xs text-muted/70 italic">点开居中封面可补充或查看详情</p>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px]">
                <button
                  type="button"
                  onClick={() => onOpenSpotlight(activeItem)}
                  className="text-life hover:opacity-80 font-medium inline-flex items-center gap-1 cursor-pointer transition-opacity"
                >
                  <Maximize2 className="w-3 h-3" />
                  <span>展开细读</span>
                </button>

                {authenticated && (
                  <>
                    <button
                      type="button"
                      onClick={() => onEdit(activeItem)}
                      className="text-muted hover:text-ink inline-flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <Pencil className="w-3 h-3" /> 编辑
                    </button>

                    {confirmDeleteId === activeItem.id ? (
                      <span className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDeleteId(null);
                            void onDelete(activeItem);
                          }}
                          className="px-2 py-0.5 rounded-md bg-rose-600 text-white font-medium cursor-pointer"
                        >
                          确认删除
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="text-muted hover:text-ink cursor-pointer"
                        >
                          取消
                        </button>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(activeItem.id)}
                        className="text-muted hover:text-rose-600 dark:hover:text-rose-400 inline-flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <Trash2 className="w-3 h-3" /> 删除
                      </button>
                    )}
                  </>
                )}
              </div>
            </m.div>

            <button
              type="button"
              disabled={count <= 1}
              onClick={() => stepBy(1)}
              aria-label="下一部作品"
              className="w-9 h-9 rounded-full border border-white/65 dark:border-white/14 bg-white/70 dark:bg-white/8 hover:border-life text-ink inline-flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-30 disabled:cursor-default transition-all hover:scale-105 shadow-[0_6px_16px_-8px_rgba(15,23,42,0.28)]"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* ==================== 4. 底部磁吸滑过卡轨（固定槽位 + 横向可滚 + 充裕顶部放大空间） ==================== */}
          {count > 1 && (
            <div className="pt-0.5 flex flex-col items-center gap-1.5">
              <div className="w-full flex justify-center">
                <div
                  ref={dockRef}
                  onPointerEnter={() => {
                    pointerInDockRef.current = true;
                  }}
                  onPointerMove={handleDockPointerMove}
                  onPointerLeave={() => {
                    pointerInDockRef.current = false;
                    resetDockMagnify();
                  }}
                  className="shelf-glass-panel shelf-no-scrollbar max-w-full overflow-x-auto rounded-[20px] px-4 sm:px-5 pt-6 pb-2 shadow-[0_16px_38px_-18px_rgba(15,23,42,0.3)]"
                >
                  <div className="flex items-end gap-3.5 sm:gap-4 w-max mx-auto">
                    {filteredItems.map((item) => (
                      <MagneticDockItem
                        key={item.id}
                        item={item}
                        active={item.id === activeItem.id}
                        registerRef={(el) => {
                          if (el) dockBtnRefs.current.set(item.id, el);
                          else dockBtnRefs.current.delete(item.id);
                        }}
                        onHoverSelect={() => {
                          if (item.id === activeItem.id) return;
                          clearHoverIntent();
                          armSwitchLock(220);
                          onSelectItemId(item.id);
                        }}
                        onClickSelect={() => {
                          clearHoverIntent();
                          if (item.id === activeItem.id) {
                            onOpenSpotlight(item);
                          } else {
                            armSwitchLock(220);
                            onSelectItemId(item.id);
                          }
                        }}
                      />
                    ))}
                  </div>
                </div>
              </div>

              <p className="text-[11px] text-muted/85 text-center hidden sm:block">
                鼠标滑过侧身封面或下方卡轨即可丝滑流转 · 点击居中封面展开细读 · 支持 ← / → 键
              </p>
            </div>
          )}
        </>
      )}
    </section>
  );
}
