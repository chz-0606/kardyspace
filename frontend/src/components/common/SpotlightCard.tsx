import { useRef, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface SpotlightCardProps {
  children: ReactNode;
  className?: string;
  interactive?: boolean;
  /** 悬停时是否轻微上浮（Hero 大卡可设为 false，仅保留双层流光聚光与边框高光） */
  lift?: boolean;
}

/**
 * 零重渲染鼠标聚光磨砂卡片（SpotlightCard v2.2）
 * - 子节点直接参与卡片自身的 flex/grid 排版（不再被额外包装层吞掉 gap / justify-between）
 * - 双层 CSS 变量光晕（内部晨光虹彩柔光 + 1.5px 跟随流光边框），0 React setState，保持 60fps
 */
export function SpotlightCard({
  children,
  className,
  interactive = true,
  lift = true,
}: SpotlightCardProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number>(0);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!interactive || !cardRef.current) return;
    if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) return;
    const { clientX, clientY } = e;
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      const el = cardRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      el.style.setProperty('--spot-x', `${clientX - rect.left}px`);
      el.style.setProperty('--spot-y', `${clientY - rect.top}px`);
      el.style.setProperty('--spot-o', '1');
    });
  };

  const handleMouseLeave = () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    if (cardRef.current) {
      cardRef.current.style.setProperty('--spot-o', '0');
    }
  };

  return (
    <div
      ref={cardRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className={cn(
        'glass-card relative overflow-hidden rounded-3xl [&>:not([data-spotlight])]:relative [&>:not([data-spotlight])]:z-10',
        interactive && lift && 'glass-card-interactive',
        className,
      )}
    >
      {interactive && (
        <>
          {/* 内部柔和晨光聚光层 */}
          <div
            data-spotlight=""
            aria-hidden="true"
            className="pointer-events-none absolute -inset-px z-0 rounded-3xl transition-opacity duration-300 ease-out"
            style={{
              opacity: 'var(--spot-o, 0)',
              background: 'var(--spotlight-inner)',
            }}
          />
          {/* 边缘 1.5px 磁吸流光边框层 */}
          <div
            data-spotlight=""
            aria-hidden="true"
            className="spotlight-border-ring pointer-events-none absolute inset-0 z-20 rounded-3xl transition-opacity duration-300 ease-out"
            style={{
              opacity: 'var(--spot-o, 0)',
            }}
          />
        </>
      )}
      {children}
    </div>
  );
}
