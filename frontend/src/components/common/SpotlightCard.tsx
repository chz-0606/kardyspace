import { useState, type ReactNode } from 'react';
import { useReducedMotion } from 'motion/react';
import { cn } from '@/lib/utils';

interface SpotlightCardProps {
  children: ReactNode;
  className?: string;
  interactive?: boolean;
}

/**
 * 鼠标跟随微光玻璃卡片（Spotlight Bento Card）
 * - 鼠标在卡片上滑动时，柔和径向光晕跟随指针轻柔照亮表面与边框
 * - 开启系统减弱动画时自动退化为静态磨砂玻璃卡片
 */
export function SpotlightCard({ children, className, interactive = true }: SpotlightCardProps) {
  const prefersReduced = useReducedMotion();
  const [pos, setPos] = useState<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });

  return (
    <div
      onMouseMove={
        prefersReduced
          ? undefined
          : (e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              setPos({ x: e.clientX - rect.left, y: e.clientY - rect.top, active: true });
            }
      }
      onMouseLeave={prefersReduced ? undefined : () => setPos((p) => ({ ...p, active: false }))}
      className={cn(
        'glass-card rounded-3xl relative overflow-hidden',
        interactive && 'glass-card-interactive',
        className,
      )}
    >
      {!prefersReduced && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-px transition-opacity duration-300"
          style={{
            opacity: pos.active ? 1 : 0,
            background: `radial-gradient(420px circle at ${pos.x}px ${pos.y}px, var(--spotlight-color), transparent 65%)`,
          }}
        />
      )}
      <div className="relative z-10 h-full">{children}</div>
    </div>
  );
}
