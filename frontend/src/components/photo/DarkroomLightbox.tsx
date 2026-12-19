import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, Eye, EyeOff, RotateCw, X } from 'lucide-react';
import { formatCnDate, formatExifLine } from '@/lib/utils';
import type { PublicPhoto } from '@/types/api';

interface DarkroomLightboxProps {
  photos: PublicPhoto[];
  currentIndex: number;
  onClose: () => void;
  onChangeIndex: (idx: number) => void;
}

/**
 * 暗房沉浸灯箱
 * - 平时网站为晨光浅色，点开摄影大图瞬间切入护眼暗房深底，让光影层次最大化
 * - 支持键盘 ← / → 切图、Esc 退出
 * - 支持一键隐藏 EXIF 铭牌纯净看图，以及「↻ 翻看背面」读拍摄碎碎念
 */
export function DarkroomLightbox({
  photos,
  currentIndex,
  onClose,
  onChangeIndex,
}: DarkroomLightboxProps) {
  const [showExif, setShowExif] = useState(true);
  const [flipped, setFlipped] = useState(false);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const touchStartXRef = useRef<number | null>(null);

  const photo = photos[currentIndex];

  useEffect(() => {
    setFlipped(false);
  }, [currentIndex]);

  // 焦点管理：打开自动聚焦关闭按钮，退出恢复触发前焦点
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    closeBtnRef.current?.focus();
    return () => {
      previous?.focus?.();
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft') onChangeIndex((currentIndex - 1 + photos.length) % photos.length);
      if (e.key === 'ArrowRight') onChangeIndex((currentIndex + 1) % photos.length);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [currentIndex, photos.length, onClose, onChangeIndex]);

  if (!photo || typeof document === 'undefined') return null;

  const exifLine = formatExifLine(photo.exif_public);

  return createPortal(
    <div
      className="fixed inset-0 z-50 bg-[#0b0d0e]/95 text-[#f3f1ea] backdrop-blur-md flex flex-col"
      role="dialog"
      aria-modal="true"
      aria-label="暗房摄影灯箱"
    >
      {/* 顶部控制栏 */}
      <div className="flex items-center justify-between gap-2 px-4 sm:px-6 py-3.5 border-b border-white/10">
        <div className="text-xs font-mono tabular-nums text-white/70">
          {String(currentIndex + 1).padStart(2, '0')} / {String(photos.length).padStart(2, '0')}
          {photo.roll_title && <span className="ml-2.5 text-white/90 font-sans">{photo.roll_title}</span>}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setFlipped((v) => !v)}
            className="min-h-[36px] px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCw className="w-3.5 h-3.5" />
            {flipped ? '回到正面光影' : '翻看照片背面'}
          </button>
          <button
            type="button"
            onClick={() => setShowExif((v) => !v)}
            aria-label={showExif ? '隐藏参数铭牌' : '显示参数铭牌'}
            className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs inline-flex items-center gap-1.5 cursor-pointer"
          >
            {showExif ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{showExif ? '纯净看图' : '显示 EXIF'}</span>
          </button>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="关闭灯箱"
            className="min-h-[36px] min-w-[36px] rounded-lg bg-white/10 hover:bg-white/20 inline-flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 中央画面或背面明信片（支持移动端左右滑切图） */}
      <div
        className="flex-1 relative flex items-center justify-center p-4 sm:p-8 overflow-hidden"
        onTouchStart={(e) => {
          touchStartXRef.current = e.touches[0]?.clientX ?? null;
        }}
        onTouchEnd={(e) => {
          const startX = touchStartXRef.current;
          const endX = e.changedTouches[0]?.clientX ?? null;
          touchStartXRef.current = null;
          if (startX === null || endX === null || photos.length <= 1) return;
          const dx = endX - startX;
          if (Math.abs(dx) > 52) {
            onChangeIndex((currentIndex + (dx < 0 ? 1 : -1) + photos.length) % photos.length);
          }
        }}
      >
        {photos.length > 1 && (
          <button
            type="button"
            onClick={() => onChangeIndex((currentIndex - 1 + photos.length) % photos.length)}
            aria-label="上一张"
            className="absolute left-3 sm:left-6 z-10 min-h-[44px] min-w-[44px] rounded-full bg-white/10 hover:bg-white/20 inline-flex items-center justify-center cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
        )}

        {!flipped ? (
          <img
            src={photo.display_url}
            alt={photo.back_note || photo.series_tag || '摄影作品'}
            className="max-h-[74vh] max-w-[88vw] object-contain rounded-lg shadow-2xl"
          />
        ) : (
          <div className="w-full max-w-lg rounded-2xl bg-[#f7f4ec] text-[#1c2e2a] p-6 sm:p-8 shadow-2xl space-y-5">
            <div className="flex items-center justify-between text-xs font-mono text-[#64736c] border-b border-dashed border-[#d7d0c0] pb-3">
              <span>PHOTO BACK · 照片背面</span>
              <span>{formatCnDate(photo.shot_at)}</span>
            </div>
            <p className="text-base leading-relaxed font-serif">
              {photo.back_note || '这张照片没有写背面文字，把一切留给画面本身。'}
            </p>
            <div className="pt-3 border-t border-dashed border-[#d7d0c0] flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-[#52635d]">
              <span>📍 {photo.exif_public.location || '未标注地点'}</span>
              <span>{photo.exif_public.camera || 'Digital Camera'}</span>
            </div>
          </div>
        )}

        {photos.length > 1 && (
          <button
            type="button"
            onClick={() => onChangeIndex((currentIndex + 1) % photos.length)}
            aria-label="下一张"
            className="absolute right-3 sm:right-6 z-10 min-h-[44px] min-w-[44px] rounded-full bg-white/10 hover:bg-white/20 inline-flex items-center justify-center cursor-pointer"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* 底部极简 EXIF 参数铭牌（仅使用脱敏白名单字段） */}
      {showExif && (
        <div className="px-4 sm:px-6 py-3.5 border-t border-white/10 bg-black/35 flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="text-white font-semibold">{photo.exif_public.camera || 'CAMERA'}</span>
            {photo.exif_public.lens && <span className="text-white/65">{photo.exif_public.lens}</span>}
            {photo.exif_public.location && <span className="text-amber-300/90">· {photo.exif_public.location}</span>}
          </div>
          <div className="text-white/80">{exifLine || 'EXIF 已保留白名单字段'}</div>
        </div>
      )}
    </div>,
    document.body,
  );
}
