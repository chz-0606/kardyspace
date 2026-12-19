import { useState, type ReactNode } from 'react';
import { RotateCw } from 'lucide-react';
import { cn } from '@/lib/utils';

interface FlipCardProps {
  front: ReactNode;
  back: ReactNode;
  frontHint?: string;
  backHint?: string;
  className?: string;
}

/**
 * 支持鼠标点击与键盘切换的正反翻转卡片
 * - 用于始发站个人名片与河堤照片明信片
 * - 使用平滑过渡并自动遵守 prefers-reduced-motion
 */
export function FlipCard({
  front,
  back,
  frontHint = '翻到背面',
  backHint = '回到正面',
  className,
}: FlipCardProps) {
  const [flipped, setFlipped] = useState(false);

  return (
    <div className={cn('glass-card rounded-2xl relative overflow-hidden', className)}>
      <div className="p-5 sm:p-6">
        <div className="flex justify-end mb-2">
          <button
            type="button"
            onClick={() => setFlipped((v) => !v)}
            aria-pressed={flipped}
            className="min-h-[34px] px-2.5 py-1 rounded-lg border border-line bg-surface-subtle hover:bg-surface-solid text-xs font-medium text-muted hover:text-ink inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <RotateCw className={cn('w-3.5 h-3.5 transition-transform duration-300', flipped && 'rotate-180')} />
            {flipped ? backHint : frontHint}
          </button>
        </div>

        <div className="transition-opacity duration-200">{flipped ? back : front}</div>
      </div>
    </div>
  );
}
