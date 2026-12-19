import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { m } from 'motion/react';
import { ArrowLeft, BookOpen, Tag } from 'lucide-react';
import { api } from '@/lib/api';
import { PAGE_TRANSITION } from '@/lib/motion';
import { renderSafeMarkdown } from '@/lib/sanitize';
import { formatCnDate, MATURITY_META } from '@/lib/utils';
import { TicketCard } from '@/components/common/TicketCard';
import { SafeMarkdown } from '@/components/markdown/SafeMarkdown';
import type { PublicEntryDetail, PublicEntrySummary } from '@/types/api';

/**
 * 图书馆（/library 与 /library/:slug）
 * - 支持「全部 / 长笔记 / TIL 小记」切换与标签过滤
 * - 详情页自动生成左侧目录、显示成长阶段徽章，并经 DOMPurify 安全消毒渲染
 */
export default function LibraryPage() {
  const { slug } = useParams();
  const [entries, setEntries] = useState<PublicEntrySummary[]>([]);
  const [detail, setDetail] = useState<PublicEntryDetail | null>(null);
  const [tab, setTab] = useState<'all' | 'note' | 'til'>('all');
  const [activeTag, setActiveTag] = useState<string>('all');

  useEffect(() => {
    if (slug) {
      api.getEntryDetail(slug).then(setDetail);
    } else {
      setDetail(null);
      api.getEntries({ station: 'library' }).then((res) => setEntries(res.items));
    }
  }, [slug]);

  const headings = useMemo(
    () => (detail ? renderSafeMarkdown(detail.content_md).headings : []),
    [detail],
  );

  // 单篇笔记详情页
  if (slug && detail) {
    const mInfo = detail.maturity ? MATURITY_META[detail.maturity] : null;
    return (
      <m.div {...PAGE_TRANSITION} className="space-y-6">
        <Link
          to="/library"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-life"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> 返回笔记列表
        </Link>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* 左侧自动目录（有标题时展示） */}
          {headings.length > 0 && (
            <aside className="lg:col-span-3 lg:sticky lg:top-24 glass-card rounded-2xl p-4 space-y-2">
              <div className="text-xs font-mono text-muted">目录大纲</div>
              <nav className="space-y-1.5 text-xs">
                {headings.map((h) => (
                  <a
                    key={h.id}
                    href={`#${h.id}`}
                    className={`block hover:text-life transition-colors ${
                      h.level === 3 ? 'pl-3 text-muted' : 'font-medium text-ink'
                    }`}
                  >
                    {h.text}
                  </a>
                ))}
              </nav>
            </aside>
          )}

          <article
            className={`${
              headings.length > 0 ? 'lg:col-span-9' : 'lg:col-span-12'
            } glass-card rounded-2xl p-6 sm:p-8 space-y-5`}
          >
            <header className="space-y-3 pb-5 border-b border-line">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="px-2.5 py-0.5 rounded-full bg-explore-soft text-explore font-semibold">
                  {detail.entry_type === 'til' ? 'TIL · 今日小记' : '技术长笔记'}
                </span>
                {mInfo && (
                  <span className="px-2.5 py-0.5 rounded-full bg-life-soft text-life font-medium">
                    {mInfo.icon} {mInfo.label}
                  </span>
                )}
                <span className="font-mono text-muted">记录于 {formatCnDate(detail.occurred_at)}</span>
                <span className="font-mono text-muted">· 修订于 {formatCnDate(detail.updated_at)}</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink leading-snug">
                {detail.title}
              </h1>
              {detail.tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {detail.tags.map((t) => (
                    <span key={t} className="text-xs font-mono px-2 py-0.5 rounded-md bg-surface-subtle text-muted">
                      #{t}
                    </span>
                  ))}
                </div>
              )}
            </header>

            <SafeMarkdown content={detail.content_md} />

            {detail.related.length > 0 && (
              <section className="pt-6 mt-6 ticket-divider space-y-3">
                <h2 className="text-sm font-bold text-ink">顺路去看看</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {detail.related.map((item) => (
                    <Link
                      key={item.slug}
                      to={item.station_id === 'studio' ? `/studio/${item.slug}` : item.station_id === 'river' ? `/river/${item.slug}` : `/library/${item.slug}`}
                      className="rounded-xl border border-line bg-surface-subtle/70 hover:border-life p-3.5 transition-colors"
                    >
                      <div className="text-sm font-semibold text-ink">{item.title}</div>
                      <div className="text-xs text-muted line-clamp-1 mt-1">{item.summary}</div>
                    </Link>
                  ))}
                </div>
              </section>
            )}
          </article>
        </div>
      </m.div>
    );
  }

  const allTags = Array.from(new Set(entries.flatMap((e) => e.tags)));
  const filtered = entries.filter((e) => {
    if (tab !== 'all' && e.entry_type !== tab) return false;
    if (activeTag !== 'all' && !e.tags.includes(activeTag)) return false;
    return true;
  });

  return (
    <m.div {...PAGE_TRANSITION} className="space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <span className="text-xs font-mono text-explore inline-flex items-center gap-1.5">
            <BookOpen className="w-3.5 h-3.5" /> NOTES &amp; TIL · 学习笔记
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink mt-1">
            学习笔记与 TIL 便签流
          </h1>
          <p className="text-sm text-muted mt-1">
            不需要写成长篇大论才敢发布——5 行踩坑命令也能做一张精致的无图票根记下来。
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-line bg-surface p-1 text-xs shrink-0">
          {(
            [
              ['all', '全部'],
              ['note', '长笔记'],
              ['til', 'TIL 小记'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`min-h-[34px] px-3 py-1 rounded-lg font-medium cursor-pointer transition-colors ${
                tab === key ? 'bg-ink text-canvas' : 'text-muted hover:text-ink'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      {/* 标签筛选 */}
      {allTags.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Tag className="w-3.5 h-3.5 text-muted" />
          <button
            type="button"
            onClick={() => setActiveTag('all')}
            className={`px-2.5 py-1 rounded-full border cursor-pointer ${
              activeTag === 'all' ? 'bg-life-soft border-life/30 text-life font-semibold' : 'border-line bg-surface text-muted'
            }`}
          >
            全部标签
          </button>
          {allTags.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setActiveTag(t)}
              className={`px-2.5 py-1 rounded-full border cursor-pointer ${
                activeTag === t ? 'bg-life-soft border-life/30 text-life font-semibold' : 'border-line bg-surface text-muted hover:text-ink'
              }`}
            >
              #{t}
            </button>
          ))}
        </div>
      )}

      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map((item) => {
          const mInfo = item.maturity ? MATURITY_META[item.maturity] : null;
          return (
            <Link key={item.slug} to={`/library/${item.slug}`} className="block">
              <TicketCard
                badge={item.entry_type === 'til' ? 'TIL · 今日小记' : '长笔记'}
                tone={item.entry_type === 'til' ? 'explore' : 'life'}
                date={item.occurred_at}
                title={item.title}
                summary={item.summary}
                footerLeft={
                  <span className="font-mono">
                    {item.tags.map((t) => `#${t}`).join(' ')}
                  </span>
                }
                footerRight={
                  mInfo ? (
                    <span className="px-2 py-0.5 rounded-full bg-life-soft text-life font-medium">
                      {mInfo.icon} {mInfo.label}
                    </span>
                  ) : null
                }
              />
            </Link>
          );
        })}
      </section>
    </m.div>
  );
}
