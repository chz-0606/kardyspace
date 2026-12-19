import { useState } from 'react';
import { m } from 'motion/react';
import { Camera, ChevronLeft, ChevronRight, Maximize2 } from 'lucide-react';
import { SPRING_GENTLE } from '@/lib/motion';
import { formatExifLine } from '@/lib/utils';
import type { PublicPhoto } from '@/types/api';

interface HeroPhotoStackProps {
  photos: PublicPhoto[];
  onOpenLightbox: (index: number) => void;
}

/**
 * 首页 Hero 右侧：可交互 3D 叠放相机相片堆
 * - 悬停像实体相纸一样微微展开，点击顶层照片或左右按钮丝滑切下一张
 * - 底部自带真实相机白边 EXIF 铭牌，点击放大直入暗房沉浸灯箱
 */
export function HeroPhotoStack({ photos, onOpenLightbox }: HeroPhotoStackProps) {
  const [active, setActive] = useState(0);
  const [hovered, setHovered] = useState(false);

  if (photos.length === 0) return null;

  const total = photos.length;
  const safeActive = active % total;
  const next = () => setActive((i) => (i + 1) % total);
  const prev = () => setActive((i) => (i - 1 + total) % total);

  // 取当前及后面 2 张组成 3 层立体相片堆
  const stackIndices = [
    (safeActive + 2) % total,
    (safeActive + 1) % total,
    safeActive,
  ];
  const current = photos[safeActive];

  return (
    <div
      className="relative select-none"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {/* 柔和底层彩光映衬 */}
      <div
        aria-hidden="true"
        className="absolute inset-4 rounded-3xl blur-2xl opacity-50 pointer-events-none"
        style={{
          background: 'linear-gradient(135deg, rgba(14,165,233,0.28), rgba(16,185,129,0.22), rgba(249,115,22,0.26))',
        }}
      />

      {/* 立体相片堆画布 */}
      <div className="relative h-[300px] sm:h-[325px] w-full flex items-center justify-center">
        {stackIndices.map((photoIdx, layer) => {
          const item = photos[photoIdx];
          const isTop = layer === 2;
          const depth = 2 - layer; // 0=顶层, 1=中层, 2=底层
          const rotate = depth === 0 ? (hovered ? -1.5 : -2.5) : depth === 1 ? (hovered ? 6 : 3.5) : hovered ? -8 : -5;
          const translateX = depth === 0 ? 0 : depth === 1 ? (hovered ? 20 : 12) : hovered ? -20 : -11;
          const translateY = depth * 8;
          const scale = 1 - depth * 0.055;

          return (
            <m.div
              key={`${item.id}-${layer}`}
              animate={{
                rotate,
                x: translateX,
                y: translateY,
                scale,
                opacity: 1 - depth * 0.14,
              }}
              transition={SPRING_GENTLE}
              onClick={isTop ? next : undefined}
              style={{ zIndex: layer + 1 }}
              className={`absolute w-[88%] max-w-[360px] rounded-2xl bg-surface-solid p-2.5 pb-3 border border-white/80 dark:border-white/10 shadow-xl ${
                isTop ? 'cursor-pointer' : 'pointer-events-none'
              }`}
            >
              <div className="aspect-[16/10] w-full rounded-xl overflow-hidden bg-slate-900 relative">
                <img
                  src={item.display_url}
                  alt={item.back_note || item.series_tag || '相机作品'}
                  className="w-full h-full object-cover"
                />
                {isTop && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenLightbox(photoIdx);
                    }}
                    aria-label="在暗房灯箱查看大图"
                    className="absolute top-2.5 right-2.5 min-h-[32px] px-2.5 py-1 rounded-lg bg-black/55 hover:bg-black/75 text-white text-xs font-medium backdrop-blur-md inline-flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <Maximize2 className="w-3.5 h-3.5" /> 大图
                  </button>
                )}
              </div>

              <div className="mt-2.5 px-1 flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-ink truncate inline-flex items-center gap-1.5">
                  <Camera className="w-3.5 h-3.5 text-life shrink-0" />
                  {item.exif_public.location || item.series_tag || '光影切片'}
                </span>
                <span className="font-mono text-[11px] text-muted tabular-nums shrink-0">
                  {item.exif_public.focal_length} · {item.exif_public.aperture}
                </span>
              </div>
            </m.div>
          );
        })}
      </div>

      {/* 底部控制与完整 EXIF 条 */}
      <div className="mt-1 flex items-center justify-between gap-2 px-2">
        <div className="text-[11px] font-mono text-muted truncate tabular-nums">
          {current.exif_public.camera || 'CAMERA'} · {formatExifLine(current.exif_public)}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={prev}
            aria-label="上一张预览"
            className="w-8 h-8 rounded-full border border-line bg-surface-solid hover:border-life text-ink inline-flex items-center justify-center cursor-pointer transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="font-mono text-xs tabular-nums text-muted">
            {active + 1}/{total}
          </span>
          <button
            type="button"
            onClick={next}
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
