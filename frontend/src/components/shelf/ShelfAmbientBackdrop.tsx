import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import { resolveMutedSwatch, type ShelfEntry } from '@/lib/shelfMeta';

interface ShelfAmbientBackdropProps {
  item: ShelfEntry | null;
}

interface AmbientSlot {
  key: string;
  coverUrl: string;
  glowA: string;
  glowB: string;
}

function makeSlot(item: ShelfEntry | null, brokenUrls: Record<string, true>): AmbientSlot {
  const swatch = resolveMutedSwatch(item?.accent_color);
  const rawCover = item?.cover_url?.trim() ?? '';
  const coverUrl = rawCover && !brokenUrls[rawCover] ? rawCover : '';
  return {
    key: item ? `${item.id}-${coverUrl || swatch.key}` : 'shelf-empty-ambient',
    coverUrl,
    glowA: swatch.glowA,
    glowB: swatch.glowB,
  };
}

/**
 * 方案一核心：整屏沉浸流光背景层（严格固定双槽交叉淡化）
 * - 无论快速横扫多少作品，DOM 内永远最多只有 2 个全屏模糊图层，杜绝显存与合成掉帧
 * - 仅在真实有效封面存在时挂载 <img referrerPolicy="no-referrer" />，零空 src="" 节点
 * - 挂载在 AppShell isolate 内 fixed inset-0 -z-[5]，越过舞台边框自然照亮整屏
 */
export function ShelfAmbientBackdrop({ item }: ShelfAmbientBackdropProps) {
  const prefersReduced = Boolean(useReducedMotion());
  const [brokenUrls, setBrokenUrls] = useState<Record<string, true>>({});

  const nextSlot = makeSlot(item, brokenUrls);
  const [state, setState] = useState<{
    slots: [AmbientSlot, AmbientSlot | null];
    active: 0 | 1;
  }>(() => ({
    slots: [nextSlot, null],
    active: 0,
  }));

  const currentActiveKeyRef = useRef(state.slots[state.active]?.key ?? '');
  currentActiveKeyRef.current = state.slots[state.active]?.key ?? '';

  useEffect(() => {
    if (nextSlot.key === currentActiveKeyRef.current) return;
    setState((prev) => {
      const nextActive: 0 | 1 = prev.active === 0 ? 1 : 0;
      const nextSlots: [AmbientSlot, AmbientSlot | null] = [prev.slots[0], prev.slots[1]];
      nextSlots[nextActive] = nextSlot;
      return { slots: nextSlots, active: nextActive };
    });
  }, [nextSlot.key, nextSlot.coverUrl, nextSlot.glowA, nextSlot.glowB]);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-[5] overflow-hidden select-none"
    >
      {state.slots.map((slot, idx) => {
        if (!slot) return null;
        const isActive = idx === state.active;
        return (
          <div
            key={idx}
            style={{
              opacity: isActive ? 1 : 0,
              transform: isActive ? 'scale(1.04)' : 'scale(1.11)',
              transition: prefersReduced
                ? 'none'
                : 'opacity 680ms cubic-bezier(0.22, 1, 0.36, 1), transform 980ms cubic-bezier(0.22, 1, 0.36, 1)',
              willChange: 'opacity, transform',
            }}
            className="absolute -inset-12"
          >
            {slot.coverUrl ? (
              <img
                src={slot.coverUrl}
                alt=""
                referrerPolicy="no-referrer"
                decoding="async"
                onError={() =>
                  setBrokenUrls((prev) =>
                    prev[slot.coverUrl] ? prev : { ...prev, [slot.coverUrl]: true },
                  )
                }
                className="w-full h-full object-cover blur-[58px] saturate-[1.68] opacity-[0.64] dark:opacity-[0.74]"
              />
            ) : (
              <div
                className="w-full h-full"
                style={{
                  background: `radial-gradient(56% 52% at 24% 26%, ${slot.glowA}, transparent 68%), radial-gradient(54% 48% at 78% 72%, ${slot.glowB}, transparent 70%)`,
                }}
              />
            )}
          </div>
        );
      })}

      {/* 亮/暗自适应通透柔光面纱：保证色彩氛围感充盈全屏的同时文字始终清晰易读 */}
      <div className="absolute inset-0 shelf-ambient-scrim backdrop-blur-[10px]" />
    </div>
  );
}
