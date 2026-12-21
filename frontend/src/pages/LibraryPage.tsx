import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { m } from 'motion/react';
import { ArrowLeft, BookOpen, Plus, RefreshCw, Tag } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';
import { PAGE_TRANSITION } from '@/lib/motion';
import { renderSafeMarkdown } from '@/lib/sanitize';
import { formatCnDate, MATURITY_META } from '@/lib/utils';
import { TicketCard } from '@/components/common/TicketCard';
import { SafeMarkdown } from '@/components/markdown/SafeMarkdown';
import type { PublicEntryDetail, PublicEntrySummary } from '@/types/api';

const PAGE_SIZE = 12;

/**
 * 笔记与小记（/library 与 /library/:slug）
 * - 支持「全部 / 长笔记 / TIL 小记」切换、标签过滤与分页加载更多
 * - 详情页自动生成目录大纲、展示成长阶段徽章，并具备加载 / 404 / 重试兜底
 */
export default function LibraryPage() {
  const { slug } = useParams();
  const { authenticated } = useAuth();
  const [entries, setEntries] = useState<PublicEntrySummary[]>([]);
  const [total, setTotal] = useState(0);
  const [allTags, setAllTags] = useState<string[]>([]);
  const [detail, setDetail] = useState<PublicEntryDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<'all' | 'note' | 'til'>('all');
  const [activeTag, setActiveTag] = useState<string>('all');
  const queryEpochRef = useRef(0);

  // 详情页加载
  useEffect(() => {
    if (!slug) {
      setDetail(null);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError('');
    setDetail(null);
    api
      .getEntryDetail(slug, controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return;
        setDetail(res);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : '加载文章失败');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [slug]);

  // 列表页加载（切换 tab / tag 递增 epoch，阻断旧筛选的 loadMore 竞态）
  const loadList = useCallback(
    async (pageNum: number, append: boolean, signal?: AbortSignal) => {
      if (!append) queryEpochRef.current += 1;
      const epoch = queryEpochRef.current;
      if (append) {
        setLoadingMore(true);
      } else {
        setLoading(true);
      }
      setError('');
      try {
        const res = await api.getEntries(
          {
            station: 'library',
            entry_type: tab === 'all' ? undefined : tab,
            tag: activeTag === 'all' ? undefined : activeTag,
            page: pageNum,
            page_size: PAGE_SIZE,
          },
          signal,
        );
        if (signal?.aborted || epoch !== queryEpochRef.current) return;
        setTotal(res.total);
        setEntries((prev) => (append ? [...prev, ...res.items] : res.items));
        setAllTags((prev) => {
          const merged = new Set(prev);
          for (const item of res.items) {
            for (const t of item.tags) merged.add(t);
          }
          return Array.from(merged);
        });
      } catch (err) {
        if (signal?.aborted || epoch !== queryEpochRef.current) return;
        setError(err instanceof Error ? err.message : '加载笔记列表失败');
      } finally {
        if (!signal?.aborted && epoch === queryEpochRef.current) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [tab, activeTag],
  );

  useEffect(() => {
    if (slug) return;
    const controller = new AbortController();
    void loadList(1, false, controller.signal);
    return () => controller.abort();
  }, [slug, loadList]);

  const headings = useMemo(
    () => (detail ? renderSafeMarkdown(detail.content_md).headings : []),
    [detail],
  );

  // 单篇笔记详情页
  if (slug) {
    if (loading) {
      return (
        <div className="glass-card rounded-2xl p-10 text-center text-xs font-mono text-muted">
          正在打开这篇笔记...
        </div>
      );
    }

    if (error || !detail) {
      return (
        <m.div {...PAGE_TRANSITION} className="glass-card rounded-2xl p-10 text-center space-y-4">
          <h1 className="text-xl font-bold text-ink">{error || '没有找到这篇笔记'}</h1>
          <p className="text-sm text-muted">它可能已转为私密、尚未公开或链接地址有误。</p>
          <Link
            to="/library"
            className="inline-flex items-center gap-1.5 min-h-[38px] px-4 py-2 rounded-xl bg-ink text-canvas text-xs font-semibold"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> 返回笔记列表
          </Link>
        </m.div>
      );
    }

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
                  {detail.entry_type === 'til' ? '随手小记' : '深度长文'}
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

            {detail.cover_url && (
              <img src={detail.cover_url} alt={detail.title} className="w-full rounded-xl border border-line" />
            )}

            <SafeMarkdown content={detail.content_md} />

            {detail.related.length > 0 && (
              <section className="pt-6 mt-6 ticket-divider space-y-3">
                <h2 className="text-sm font-bold text-ink">顺路去看看</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {detail.related.map((item) => (
                    <Link
                      key={item.slug}
                      to={
                        item.station_id === 'studio'
                          ? `/studio/${item.slug}`
                          : item.station_id === 'river'
                            ? `/river/${item.slug}`
                            : `/library/${item.slug}`
                      }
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

  return (
    <m.div {...PAGE_TRANSITION} className="space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <span className="text-xs font-mono text-explore inline-flex items-center gap-1.5">
            <BookOpen className="w-3.5 h-3.5" /> NOTES · 笔记与小记
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink mt-1">
            笔记与随手小记
          </h1>
          <p className="text-sm text-muted mt-1">
            不需要写成长篇大论才敢发布——几行灵感、一个知识点或一篇深度整理，都能清楚归档在这里。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {authenticated && (
            <>
              <Link
                to="/desk/write?new=til"
                className="min-h-[36px] px-3 py-1.5 rounded-xl bg-explore-soft border border-explore/30 text-explore text-xs font-semibold inline-flex items-center gap-1 hover:opacity-90"
              >
                <Plus className="w-3.5 h-3.5" /> 写小记
              </Link>
              <Link
                to="/desk/write?new=note"
                className="min-h-[36px] px-3 py-1.5 rounded-xl bg-life-soft border border-life/30 text-life text-xs font-semibold inline-flex items-center gap-1 hover:opacity-90"
              >
                <Plus className="w-3.5 h-3.5" /> 写长文
              </Link>
            </>
          )}
          <div className="inline-flex rounded-xl border border-line bg-surface p-1 text-xs">
            {(
              [
                ['all', '全部'],
                ['til', '随手小记'],
                ['note', '深度长文'],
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
              activeTag === 'all'
                ? 'bg-life-soft border-life/30 text-life font-semibold'
                : 'border-line bg-surface text-muted'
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
                activeTag === t
                  ? 'bg-life-soft border-life/30 text-life font-semibold'
                  : 'border-line bg-surface text-muted hover:text-ink'
              }`}
            >
              #{t}
            </button>
          ))}
        </div>
      )}

      {error ? (
        <div className="glass-card rounded-2xl p-8 text-center space-y-3">
          <p className="text-sm text-explore">{error}</p>
          <button
            type="button"
            onClick={() => void loadList(1, false)}
            className="min-h-[36px] px-4 py-1.5 rounded-xl bg-ink text-canvas text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> 重新加载
          </button>
        </div>
      ) : loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[0, 1, 2, 3].map((k) => (
            <div key={k} className="glass-card rounded-2xl p-6 h-40 animate-pulse bg-surface-subtle/60" />
          ))}
        </div>
      ) : entries.length === 0 ? (
        <div className="glass-card rounded-2xl p-10 text-center space-y-3">
          <p className="text-sm text-muted">当前筛选条件下暂无公开笔记。</p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {(tab !== 'all' || activeTag !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setTab('all');
                  setActiveTag('all');
                }}
                className="min-h-[36px] px-4 py-1.5 rounded-xl bg-ink text-canvas text-xs font-semibold cursor-pointer"
              >
                查看全部笔记
              </button>
            )}
            {authenticated && (
              <>
                <Link
                  to="/desk/write?new=til"
                  className="min-h-[36px] px-4 py-1.5 rounded-xl bg-explore-soft text-explore text-xs font-semibold inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> 写随手小记
                </Link>
                <Link
                  to="/desk/write?new=note"
                  className="min-h-[36px] px-4 py-1.5 rounded-xl bg-life-soft text-life text-xs font-semibold inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> 写深度长文
                </Link>
              </>
            )}
          </div>
        </div>
      ) : (
        <>
          <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {entries.map((item) => {
              const mInfo = item.maturity ? MATURITY_META[item.maturity] : null;
              return (
                <Link key={item.slug} to={`/library/${item.slug}`} className="block">
                  <TicketCard
                    badge={item.entry_type === 'til' ? '随手小记' : '深度长文'}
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

          {entries.length < total && (
            <div className="text-center pt-2">
              <button
                type="button"
                disabled={loadingMore}
                onClick={() => void loadList(Math.floor(entries.length / PAGE_SIZE) + 1, true)}
                className="min-h-[40px] px-5 py-2 rounded-xl border border-line bg-surface-solid hover:border-life text-xs font-semibold text-ink cursor-pointer disabled:opacity-60"
              >
                {loadingMore ? '正在加载更多...' : `加载更多（已显示 ${entries.length} / ${total}）`}
              </button>
            </div>
          )}
        </>
      )}
    </m.div>
  );
}
