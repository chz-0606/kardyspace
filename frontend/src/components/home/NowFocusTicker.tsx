import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, m, useReducedMotion } from 'motion/react';
import { Sparkles } from 'lucide-react';

interface NowFocusTickerProps {
  items: string[];
  /** 自动切换间隔（毫秒），默认 8000ms */
  intervalMs?: number;
}

const CARD_SLIDE_VARIANTS = {
  enter: (dir: number) => ({
    x: dir > 0 ? '104%' : '-104%',
    opacity: 0.3,
    scale: 0.975,
    zIndex: 1,
  }),
  center: {
    x: '0%',
    opacity: 1,
    scale: 1,
    zIndex: 2,
  },
  exit: (dir: number) => ({
    x: dir > 0 ? '-104%' : '104%',
    opacity: 0.3,
    scale: 0.975,
    zIndex: 0,
  }),
};

const CARD_SLIDE_TRANSITION = {
  duration: 0.56,
  ease: [0.22, 1, 0.36, 1] as const,
};

/**
 * Hero /NOW 近况整卡丝滑切换器
 * - 保持原本极简清爽的圆角卡片与纯净圆点指示器（无进度条）
 * - 每隔 8 秒整张卡片平滑横移切入下一条（进出同步等距衔接，无重影无高度抖动）
 * - 鼠标悬停自动暂停，点击圆点可顺/逆向切换；100% 尊重减弱动画偏好
 */
export function NowFocusTicker({ items, intervalMs = 8000 }: NowFocusTickerProps) {
  const prefersReduced = useReducedMotion();
  const cleanItems = useMemo(
    () => items.map((s) => s.trim()).filter(Boolean),
    [items],
  );

  const [index, setIndex] = useState(0);
  const [dir, setDir] = useState<1 | -1>(1);
  const [hovered, setHovered] = useState(false);

  const count = cleanItems.length;
  const safeIdx = count > 0 ? ((index % count) + count) % count : 0;

  useEffect(() => {
    if (count <= 1 || hovered || prefersReduced) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        setDir(1);
        setIndex((i) => (i + 1) % count);
      }
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [count, hovered, prefersReduced, intervalMs, safeIdx]);

  if (count === 0) return null;

  const jumpTo = (target: number) => {
    if (target === safeIdx) return;
    setDir(target > safeIdx ? 1 : -1);
    setIndex(target);
  };

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="relative max-w-xl overflow-hidden py-1 -my-1 px-0.5 -mx-0.5"
    >
      <AnimatePresence initial={false} mode="popLayout" custom={dir}>
        <m.div
          key={safeIdx}
          custom={dir}
          variants={CARD_SLIDE_VARIANTS}
          initial={prefersReduced ? { opacity: 0 } : 'enter'}
          animate={prefersReduced ? { opacity: 1 } : 'center'}
          exit={prefersReduced ? { opacity: 0 } : 'exit'}
          transition={prefersReduced ? { duration: 0.18 } : CARD_SLIDE_TRANSITION}
          className="w-full rounded-2xl bg-surface-subtle/85 border border-line p-3.5 space-y-2 will-change-transform"
        >
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-life">
              <Sparkles className="w-3.5 h-3.5 shrink-0" /> /NOW · 最近正在关注
            </span>

            {count > 1 && (
              <div className="flex items-center gap-0.5">
                {cleanItems.map((_, i) => {
                  const active = i === safeIdx;
                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() => jumpTo(i)}
                      aria-label={`查看第 ${i + 1} 条近况`}
                      className="py-1 px-0.5 cursor-pointer group"
                    >
                      <span
                        className={`block h-1.5 rounded-full transition-all duration-300 ${
                          active
                            ? 'w-5 bg-life'
                            : 'w-1.5 bg-line group-hover:bg-muted'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <p className="text-xs sm:text-sm font-medium text-ink leading-6 min-h-[24px]">
            {cleanItems[safeIdx]}
          </p>
        </m.div>
      </AnimatePresence>
    </div>
  );
}
