import { useRef, useState } from 'react';
import { AnimatePresence, m, useMotionValue, useReducedMotion, useTransform } from 'motion/react';
import { Camera, ChevronLeft, ChevronRight, Maximize2 } from 'lucide-react';
import { formatExifLine } from '@/lib/utils';
import type { PublicPhoto } from '@/types/api';

interface HeroPhotoStackProps {
  photos: PublicPhoto[];
  onOpenLightbox: (index: number) => void;
}

type DeckAction = {
  kind: 'dismiss' | 'restore';
  dir: -1 | 1;
  isTop?: boolean;
  targetX?: number;
  targetY?: number;
  targetRotate?: number;
  targetScale?: number;
  targetOpacity?: number;
};

const STACK_SPRING = {
  type: 'spring' as const,
  stiffness: 320,
  damping: 30,
  mass: 0.75,
};

const CARD_VARIANTS = {
  enter: (ctx: DeckAction) =>
    ctx.kind === 'restore' && ctx.isTop
      ? { x: -240, y: 8, rotate: -11, scale: 0.96, opacity: 0 }
      : {
          x: ctx.targetX ?? 0,
          y: (ctx.targetY ?? 0) + 12,
          rotate: ctx.targetRotate ?? 0,
          scale: 0.86,
          opacity: 0,
        },
  center: (ctx: DeckAction) => ({
    x: ctx.targetX ?? 0,
    y: ctx.targetY ?? 0,
    rotate: ctx.targetRotate ?? 0,
    scale: ctx.targetScale ?? 1,
    opacity: ctx.targetOpacity ?? 1,
  }),
  exit: (ctx: DeckAction) =>
    ctx.kind === 'dismiss'
      ? {
          x: ctx.dir * 270,
          y: 14,
          rotate: ctx.dir * 14,
          scale: 0.92,
          opacity: 0,
          transition: { duration: 0.25, ease: [0.32, 0, 0.2, 1] as const },
        }
      : {
          scale: 0.84,
          y: 22,
          opacity: 0,
          transition: { duration: 0.2 },
        },
};

interface DraggableTopCardProps {
  item: PublicPhoto;
  photoIdx: number;
  canDrag: boolean;
  hovered: boolean;
  onDismiss: (dir: -1 | 1) => void;
  onOpenLightbox: (index: number) => void;
}

/**
 * 独立顶层可拖拽相纸卡片：
 * - 独立管理本地 dragX / dragRotate MotionValue，与外层堆叠动画零冲突
 * - 拖拽超过阈值或快速甩动时，沿真实手势方向飞出并无缝露出下方已预渲染的下一张相片
 */
function DraggableTopCard({
  item,
  photoIdx,
  canDrag,
  hovered,
  onDismiss,
  onOpenLightbox,
}: DraggableTopCardProps) {
  const dragX = useMotionValue(0);
  const dragRotate = useTransform(dragX, [-220, 0, 220], [-11, 0, 11]);
  const draggedRef = useRef(false);

  return (
    <m.div
      drag={canDrag ? 'x' : false}
      dragDirectionLock
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={0.68}
      dragTransition={{ bounceStiffness: 420, bounceDamping: 32 }}
      onDragStart={() => {
        draggedRef.current = true;
      }}
      onDragEnd={(_, info) => {
        if (info.offset.x < -64 || info.velocity.x < -280) {
          onDismiss(-1);
        } else if (info.offset.x > 64 || info.velocity.x > 280) {
          onDismiss(1);
        }
        window.setTimeout(() => {
          draggedRef.current = false;
        }, 120);
      }}
      style={{ x: dragX, rotate: dragRotate }}
      whileDrag={{ scale: 1.015, cursor: 'grabbing' }}
      className={`w-full rounded-2xl bg-surface-solid p-2.5 pb-3 border border-white/80 dark:border-white/12 shadow-[0_18px_40px_-14px_rgba(15,23,42,0.22)] dark:shadow-[0_20px_46px_-14px_rgba(0,0,0,0.58)] transition-transform duration-300 ${
        hovered ? '-rotate-[0.6deg]' : '-rotate-[1.4deg]'
      } ${canDrag ? 'cursor-grab active:cursor-grabbing' : ''}`}
    >
      <div className="aspect-[16/10] w-full rounded-xl overflow-hidden bg-surface-subtle relative ring-1 ring-inset ring-black/5 dark:ring-white/10">
        <img
          src={item.display_url}
          alt={item.back_note || item.series_tag || '光影作品'}
          draggable={false}
          className="w-full h-full object-cover scale-[1.01] pointer-events-none select-none"
        />
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            if (!draggedRef.current) onOpenLightbox(photoIdx);
          }}
          aria-label="在暗房灯箱查看大图"
          className="absolute top-2.5 right-2.5 min-h-[32px] px-2.5 py-1 rounded-lg bg-slate-900/55 hover:bg-slate-900/75 text-white text-xs font-medium backdrop-blur-md inline-flex items-center gap-1 cursor-pointer transition-colors"
        >
          <Maximize2 className="w-3.5 h-3.5" /> 大图
        </button>
      </div>

      <div className="mt-2.5 px-1 flex items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-ink truncate inline-flex items-center gap-1.5">
          <Camera className="w-3.5 h-3.5 text-life shrink-0" />
          {item.exif_public.location || item.series_tag || '光影切片'}
        </span>
        <span className="font-mono text-[11px] text-muted tabular-nums shrink-0">
          {[item.exif_public.focal_length, item.exif_public.aperture].filter(Boolean).join(' · ') || 'PHOTO'}
        </span>
      </div>
    </m.div>
  );
}

/**
 * 首页 Hero 右侧：可物理拖拽甩动的 3D 相机相片叠放堆（v2.3 单调槽位零闪跳物理版）
 * - 使用单调递增槽位 key（seq + depth），任意张数（1/2/3/4+）均零重复 key、零画面闪跳
 * - 向左或向右甩出顶层相片，下方早已露出的下一张平滑升至顶层；点「←」上一张从左侧丝滑飞回顶层
 */
export function HeroPhotoStack({ photos, onOpenLightbox }: HeroPhotoStackProps) {
  const prefersReduced = useReducedMotion();
  const [seq, setSeq] = useState(0);
  const [action, setAction] = useState<DeckAction>({ kind: 'dismiss', dir: -1 });
  const [hovered, setHovered] = useState(false);

  if (photos.length === 0) return null;

  const total = photos.length;
  const safeActive = ((seq % total) + total) % total;
  const current = photos[safeActive];

  const dismissTop = (dir: -1 | 1) => {
    if (total <= 1) return;
    setAction({ kind: 'dismiss', dir });
    setSeq((s) => s + 1);
  };

  const restorePrev = () => {
    if (total <= 1) return;
    setAction({ kind: 'restore', dir: -1 });
    setSeq((s) => s - 1);
  };

  const visibleDepths = total >= 3 ? [2, 1, 0] : total === 2 ? [1, 0] : [0];

  return (
    <div
      className="relative select-none"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {/* 柔和底层彩光映衬 */}
      <div
        aria-hidden="true"
        className="absolute inset-4 rounded-3xl blur-2xl opacity-45 pointer-events-none"
        style={{
          background:
            'linear-gradient(135deg, rgba(14,165,233,0.26), rgba(16,185,129,0.20), rgba(249,115,22,0.22))',
        }}
      />

      {/* 立体相片堆画布 */}
      <div className="relative h-[300px] sm:h-[325px] w-full flex items-center justify-center touch-pan-y">
        <AnimatePresence initial={false} custom={action}>
          {visibleDepths.map((depth) => {
            const slotKey = seq + depth;
            const photoIdx = ((slotKey % total) + total) % total;
            const item = photos[photoIdx];
            const isTop = depth === 0;
            const targetX = depth === 0 ? 0 : depth === 1 ? (hovered ? 18 : 11) : hovered ? -18 : -10;
            const targetY = depth * 8;
            const targetRotate = depth === 0 ? 0 : depth === 1 ? (hovered ? 5.2 : 3.2) : hovered ? -6.8 : -4.2;
            const targetScale = 1 - depth * 0.055;
            const targetOpacity = 1 - depth * 0.16;

            const cardCtx: DeckAction = {
              ...action,
              isTop,
              targetX,
              targetY,
              targetRotate,
              targetScale,
              targetOpacity,
            };

            return (
              <m.div
                key={slotKey}
                custom={cardCtx}
                variants={CARD_VARIANTS}
                initial={prefersReduced ? false : 'enter'}
                animate="center"
                exit={prefersReduced ? { opacity: 0, transition: { duration: 0.14 } } : 'exit'}
                transition={STACK_SPRING}
                style={{ zIndex: 10 - depth }}
                className={`absolute w-[88%] max-w-[360px] ${isTop ? '' : 'pointer-events-none'}`}
              >
                {isTop ? (
                  <DraggableTopCard
                    item={item}
                    photoIdx={photoIdx}
                    canDrag={!prefersReduced && total > 1}
                    hovered={hovered}
                    onDismiss={dismissTop}
                    onOpenLightbox={onOpenLightbox}
                  />
                ) : (
                  <div className="w-full rounded-2xl bg-surface-solid p-2.5 pb-3 border border-white/75 dark:border-white/10 shadow-lg">
                    <div className="aspect-[16/10] w-full rounded-xl overflow-hidden bg-surface-subtle ring-1 ring-inset ring-black/5 dark:ring-white/10">
                      <img
                        src={item.thumb_url}
                        alt={item.back_note || item.series_tag || '光影作品'}
                        draggable={false}
                        className="w-full h-full object-cover scale-[1.01] pointer-events-none select-none"
                      />
                    </div>
                    <div className="mt-2.5 px-1 flex items-center justify-between gap-2 text-xs opacity-80">
                      <span className="font-semibold text-ink truncate inline-flex items-center gap-1.5">
                        <Camera className="w-3.5 h-3.5 text-life shrink-0" />
                        {item.exif_public.location || item.series_tag || '光影切片'}
                      </span>
                      <span className="font-mono text-[11px] text-muted tabular-nums shrink-0">
                        {[item.exif_public.focal_length, item.exif_public.aperture].filter(Boolean).join(' · ') || 'PHOTO'}
                      </span>
                    </div>
                  </div>
                )}
              </m.div>
            );
          })}
        </AnimatePresence>
      </div>

      {/* 底部控制与提示 */}
      <div className="mt-1.5 flex items-center justify-between gap-2 px-2">
        <div className="text-[11px] font-mono text-muted truncate tabular-nums">
          {formatExifLine(current.exif_public) || '左右拖拽甩出或点箭头切图'}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={restorePrev}
            aria-label="上一张预览"
            className="w-8 h-8 rounded-full border border-line bg-surface-solid hover:border-life text-ink inline-flex items-center justify-center cursor-pointer transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="font-mono text-xs tabular-nums text-muted">
            {safeActive + 1}/{total}
          </span>
          <button
            type="button"
            onClick={() => dismissTop(-1)}
            aria-label="下一张预览"
            className="w-8 h-8 rounded-full border border-line bg-surface-solid hover:border-life text-ink inline-flex items-center justify-center cursor-pointer transition-colors"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
