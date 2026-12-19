import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface TicketCardProps {
  /** 左上角分类或站点标签 */
  badge: string;
  /** 标签色系：生活线森绿 / 探索线暖橙 */
  tone?: 'life' | 'explore' | 'neutral';
  /** 右上角等宽日期码（如 2026-12-18） */
  date?: string;
  title: string;
  summary?: string;
  /** 可选封面图；未提供时自动启用复古票根纯排版样式，绝不显得空洞 */
  coverUrl?: string | null;
  footerLeft?: ReactNode;
  footerRight?: ReactNode;
  className?: string;
  onClick?: () => void;
}

/**
 * 全站核心无图兜底票根卡片（TicketCard）
 * 设计目的：日常写 5 行 TIL 或纯文字随笔不需要勉强找配图，同样精致耐看。
 */
export function TicketCard({
  badge,
  tone = 'life',
  date,
  title,
  summary,
  coverUrl,
  footerLeft,
  footerRight,
  className,
  onClick,
}: TicketCardProps) {
  const badgeStyle =
    tone === 'explore'
      ? 'bg-explore-soft text-explore'
      : tone === 'life'
        ? 'bg-life-soft text-life'
        : 'bg-surface-subtle text-muted';

  return (
    <article
      onClick={onClick}
      className={cn(
        'glass-card glass-card-interactive rounded-2xl overflow-hidden flex flex-col justify-between',
        onClick && 'cursor-pointer',
        className,
      )}
    >
      {coverUrl && (
        <div className="h-40 w-full overflow-hidden border-b border-line/70 bg-surface-subtle">
          <img
            src={coverUrl}
            alt={title}
            loading="lazy"
            className="w-full h-full object-cover transition-transform duration-500 hover:scale-[1.03]"
          />
        </div>
      )}

      <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-3">
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className={cn('px-2.5 py-0.5 rounded-full font-semibold', badgeStyle)}>
              {badge}
            </span>
            {date && <time className="font-mono tabular-nums text-muted">{date}</time>}
          </div>

          <h3 className="text-base sm:text-lg font-bold tracking-tight text-ink leading-snug">
            {title}
          </h3>

          {summary && (
            <p className="text-sm text-muted leading-relaxed line-clamp-3">{summary}</p>
          )}
        </div>

        {(footerLeft || footerRight) && (
          <div className="ticket-divider pt-3 mt-1 flex items-center justify-between gap-2 text-xs">
            <div className="text-muted">{footerLeft}</div>
            <div>{footerRight}</div>
          </div>
        )}
      </div>
    </article>
  );
}
