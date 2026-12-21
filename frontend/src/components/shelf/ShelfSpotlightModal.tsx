import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, m, useReducedMotion } from 'motion/react';
import { ChevronLeft, ChevronRight, Lock, Pencil, Star, Trash2, X } from 'lucide-react';
import { isShortEpigraph, type ArtworkMetrics } from '@/lib/shelfLayout';
import {
  resolveMutedSwatch,
  SHELF_CAT_LABEL,
  SHELF_STATUS_LABEL,
  type ShelfEntry,
} from '@/lib/shelfMeta';

interface ShelfSpotlightModalProps {
  item: ShelfEntry | null;
  metrics: ArtworkMetrics;
  index: number;
  total: number;
  authenticated: boolean;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
  onEdit: (item: ShelfEntry) => void;
  onDelete: (item: ShelfEntry) => Promise<void> | void;
}

const EASE_MODAL = [0.22, 1, 0.36, 1] as const;

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * 点击居中 3D 主封面或「展开细读」后弹出的玻璃聚光灯细读卡
 * - 完整焦点管理（打开聚焦、Tab 焦点闭环、关闭还原）
 * - 仅当自身是最顶层 dialog 时处理 Esc / ← / →，绝不与 Ctrl+K 全站搜索弹窗冲突
 * - 低清横图严禁超过原图 1x 宽度，保证锐利清晰
 */
export function ShelfSpotlightModal({
  item,
  metrics,
  index,
  total,
  authenticated,
  onClose,
  onPrev,
  onNext,
  onEdit,
  onDelete,
}: ShelfSpotlightModalProps) {
  const prefersReduced = Boolean(useReducedMotion());
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  const isOpen = Boolean(item);

  useEffect(() => {
    setConfirmDelete(false);
    setImgFailed(false);
  }, [item?.id, item?.cover_url]);

  // 焦点接管与退出恢复
  useEffect(() => {
    if (!isOpen) return;
    const previous = document.activeElement as HTMLElement | null;
    const timer = window.setTimeout(() => {
      closeBtnRef.current?.focus();
    }, 20);
    return () => {
      window.clearTimeout(timer);
      previous?.focus?.();
    };
  }, [isOpen]);

  // 锁定页面滚动 + 最顶层弹窗键盘接管 + Tab 循环
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      // 如果上方弹出了更高层的全站搜索（Ctrl+K）等 dialog，则完全让权
      const dialogs = document.querySelectorAll('[role="dialog"]');
      const topDialog = dialogs[dialogs.length - 1];
      if (dialogRef.current && topDialog && topDialog !== dialogRef.current) {
        return;
      }

      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey) {
          if (document.activeElement === first || !dialogRef.current.contains(document.activeElement)) {
            e.preventDefault();
            last.focus();
          }
        } else if (
          document.activeElement === last ||
          !dialogRef.current.contains(document.activeElement)
        ) {
          e.preventDefault();
          first.focus();
        }
        return;
      }

      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (total > 1 && e.key === 'ArrowRight') {
        e.preventDefault();
        onNext();
      } else if (total > 1 && e.key === 'ArrowLeft') {
        e.preventDefault();
        onPrev();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, total, onClose, onPrev, onNext]);

  if (typeof document === 'undefined') return null;

  const hasCover = Boolean(item?.cover_url?.trim() && !imgFailed && metrics.status !== 'error');
  const isPanorama = hasCover && metrics.status === 'loaded' && metrics.kind === 'panorama';
  const isLowResLandscape = hasCover && metrics.status === 'loaded' && metrics.isLowResLandscape;
  const swatch = resolveMutedSwatch(item?.accent_color);
  const shortQuote = item ? isShortEpigraph(item.comment) : false;

  const artworkWidthStyle: React.CSSProperties | undefined = (() => {
    if (!hasCover) return undefined;
    if (isPanorama) {
      return metrics.isLowResPanorama
        ? { maxWidth: Math.min(metrics.width, 640) }
        : undefined;
    }
    if (isLowResLandscape) {
      return { maxWidth: Math.min(metrics.width, 460) };
    }
    if (metrics.status === 'loaded' && metrics.kind === 'portrait') {
      return { maxWidth: Math.min(268, Math.round(380 * metrics.ratio)) };
    }
    if (metrics.status === 'loaded' && metrics.kind === 'square') {
      return { maxWidth: 292 };
    }
    return { maxWidth: 440 };
  })();

  return createPortal(
    <AnimatePresence>
      {item && (
        <m.div
          key="shelf-spotlight-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReduced ? 0.01 : 0.22 }}
          onClick={onClose}
          className="fixed inset-0 z-50 bg-slate-950/60 dark:bg-black/75 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
        >
          <m.div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            initial={prefersReduced ? { opacity: 1 } : { opacity: 0, scale: 0.94, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: prefersReduced ? 0.01 : 0.3, ease: EASE_MODAL }}
            onClick={(e) => e.stopPropagation()}
            className={`relative w-full my-auto rounded-[24px] border border-white/55 dark:border-white/15 bg-white/88 dark:bg-slate-900/90 backdrop-blur-2xl shadow-[0_40px_100px_-24px_rgba(0,0,0,0.62)] overflow-hidden ${
              isPanorama ? 'max-w-[820px]' : 'max-w-[780px]'
            }`}
          >
            {/* 顶部微弱流光装饰线 */}
            <div
              aria-hidden="true"
              className="h-[2px] w-full opacity-80"
              style={{
                background: `linear-gradient(90deg, transparent 0%, ${swatch.ink} 35%, ${swatch.dot} 65%, transparent 100%)`,
              }}
            />

            <div className="p-5 sm:p-8 space-y-6">
              {/* 顶部标签与关闭栏 */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-subtle border border-line text-ink font-semibold">
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: swatch.dot }} />
                    <span>{SHELF_CAT_LABEL[item.category]}</span>
                    <span className="opacity-40">·</span>
                    <span>{SHELF_STATUS_LABEL[item.status]}</span>
                  </span>

                  <span className="font-mono text-[11px] text-muted tabular-nums px-2 py-0.5 rounded-full bg-surface-subtle/70 border border-line/70">
                    {item.occurred_at.slice(0, 10)}
                  </span>

                  {item.visibility === 'private' && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/12 text-amber-700 dark:text-amber-300 text-[11px] font-medium">
                      <Lock className="w-3 h-3" /> 仅自己可见
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  {total > 1 && (
                    <div className="inline-flex items-center gap-1 mr-1">
                      <button
                        type="button"
                        onClick={onPrev}
                        aria-label="上一部作品"
                        className="w-8 h-8 rounded-full border border-line bg-surface-solid/80 hover:border-life text-ink inline-flex items-center justify-center cursor-pointer transition-colors"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <span className="font-mono text-[11px] text-muted tabular-nums px-1.5">
                        {String(index + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}
                      </span>
                      <button
                        type="button"
                        onClick={onNext}
                        aria-label="下一部作品"
                        className="w-8 h-8 rounded-full border border-line bg-surface-solid/80 hover:border-life text-ink inline-flex items-center justify-center cursor-pointer transition-colors"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  )}

                  <button
                    ref={closeBtnRef}
                    type="button"
                    onClick={onClose}
                    aria-label="关闭细读卡片"
                    className="min-h-[32px] px-3 py-1 rounded-full border border-line bg-surface-subtle hover:bg-surface-solid text-xs text-muted hover:text-ink inline-flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">收起 (Esc)</span>
                  </button>
                </div>
              </div>

              {/* 主体自适应构图：超宽全景上下排布；其余左右排布 */}
              <div
                className={
                  isPanorama
                    ? 'space-y-6'
                    : 'grid grid-cols-1 md:grid-cols-[auto_1fr] gap-6 sm:gap-8 items-center'
                }
              >
                {/* 视觉封面 / 无图收藏牌 */}
                <div
                  className={isPanorama ? 'w-full mx-auto' : 'w-full mx-auto md:mx-0 shrink-0'}
                  style={artworkWidthStyle}
                >
                  {hasCover ? (
                    <div className="relative">
                      <img
                        src={item.cover_url}
                        alt=""
                        aria-hidden="true"
                        referrerPolicy="no-referrer"
                        className="pointer-events-none absolute inset-x-3 -bottom-3 top-3 w-[calc(100%-24px)] h-[calc(100%-12px)] object-cover rounded-2xl blur-[22px] saturate-[1.6] opacity-45 dark:opacity-60 -z-10"
                      />
                      <div className="p-[3.5px] rounded-[18px] bg-white/45 dark:bg-white/10 border border-white/70 dark:border-white/20 shadow-[0_24px_56px_-18px_rgba(15,23,42,0.42),inset_0_1px_0_rgba(255,255,255,0.85)] backdrop-blur-md">
                        <div className="rounded-[14px] overflow-hidden bg-slate-900/10">
                          <img
                            src={item.cover_url}
                            alt={item.title}
                            referrerPolicy="no-referrer"
                            onError={() => setImgFailed(true)}
                            className="w-full h-auto max-h-[380px] object-contain block mx-auto"
                          />
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div
                      className="w-[228px] mx-auto rounded-2xl border border-line px-6 py-8 space-y-4 shadow-lg"
                      style={{
                        background: `linear-gradient(155deg, ${swatch.glowA}, ${swatch.glowB})`,
                      }}
                    >
                      <span className="inline-block w-8 h-1 rounded-full bg-white/80" />
                      <div className="font-mono text-[11px] tracking-[0.16em] uppercase text-ink/75">
                        {SHELF_CAT_LABEL[item.category]}
                      </div>
                      <div className="text-xl font-bold text-ink leading-snug break-words">
                        {item.title}
                      </div>
                      {item.creator && (
                        <div className="text-xs text-ink/75 break-words">{item.creator}</div>
                      )}
                    </div>
                  )}
                </div>

                {/* 标题、星级与完整短评 */}
                <div className="space-y-4 min-w-0">
                  <div className="space-y-1.5">
                    <h2
                      id={titleId}
                      className="text-2xl sm:text-[1.9rem] font-bold tracking-tight text-ink leading-tight break-words"
                    >
                      {item.title}
                    </h2>
                    {item.creator && (
                      <p className="text-sm text-muted break-words">{item.creator}</p>
                    )}
                  </div>

                  <div
                    aria-label={`评分 ${item.rating} 星`}
                    className="inline-flex items-center gap-1 text-[#c98a1e] dark:text-[#f0be58]"
                  >
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star
                        key={i}
                        className={`w-4 h-4 ${i < item.rating ? 'fill-current' : 'opacity-20'}`}
                      />
                    ))}
                    <span className="ml-1.5 font-mono text-xs text-muted tabular-nums">
                      {item.rating}.0 / 5
                    </span>
                  </div>

                  {item.comment.trim() ? (
                    shortQuote ? (
                      <p className="font-serif text-2xl sm:text-[1.75rem] font-semibold text-ink leading-snug pt-1 break-words">
                        “{item.comment.trim()}”
                      </p>
                    ) : (
                      <p className="text-sm sm:text-[15.5px] text-ink/90 leading-[1.85] whitespace-pre-wrap break-words">
                        {item.comment.trim()}
                      </p>
                    )
                  ) : (
                    <p className="text-sm text-muted italic">暂未写下短评。</p>
                  )}

                  {/* 站主快捷运维栏 */}
                  {authenticated && (
                    <div className="pt-4 border-t border-line/80 flex flex-wrap items-center gap-3 text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onEdit(item);
                        }}
                        className="min-h-[34px] px-3.5 py-1.5 rounded-xl border border-line bg-surface-subtle hover:border-life hover:text-life text-ink inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <Pencil className="w-3.5 h-3.5" /> 编辑条目
                      </button>

                      {confirmDelete ? (
                        <span className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDelete(false);
                              onClose();
                              void onDelete(item);
                            }}
                            className="min-h-[34px] px-3.5 py-1.5 rounded-xl bg-rose-600 text-white font-medium cursor-pointer hover:bg-rose-700 transition-colors"
                          >
                            确认移除
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDelete(false)}
                            className="min-h-[34px] px-2.5 text-muted hover:text-ink cursor-pointer"
                          >
                            取消
                          </button>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(true)}
                          className="min-h-[34px] px-3.5 py-1.5 rounded-xl border border-line bg-surface-subtle hover:border-rose-500/50 hover:text-rose-600 dark:hover:text-rose-400 text-muted inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> 删除
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </m.div>
        </m.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
