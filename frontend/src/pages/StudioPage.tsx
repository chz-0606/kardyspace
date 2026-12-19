import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { m } from 'motion/react';
import { ArrowLeft, Compass, ExternalLink, RefreshCw } from 'lucide-react';
import { api } from '@/lib/api';
import { toLocalDateIso } from '@/lib/date';
import { PAGE_TRANSITION } from '@/lib/motion';
import { TicketCard } from '@/components/common/TicketCard';
import { SafeMarkdown } from '@/components/markdown/SafeMarkdown';
import type { PublicEntryDetail, PublicEntrySummary } from '@/types/api';

const PAGE_SIZE = 12;

/**
 * 作品与项目档案（/studio 与 /studio/:slug）
 * - 平等展示网站、小工具、创意实验与工程记录，已彻底移除旧版 ROS 避障模拟画布
 */
export default function StudioPage() {
  const { slug } = useParams();
  const [projects, setProjects] = useState<PublicEntrySummary[]>([]);
  const [total, setTotal] = useState(0);
  const [detail, setDetail] = useState<PublicEntryDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');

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
        setError(err instanceof Error ? err.message : '加载项目详情失败');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [slug]);

  const loadList = useCallback(async (pageNum: number, append: boolean, signal?: AbortSignal) => {
    if (append) {
      setLoadingMore(true);
    } else {
      setLoading(true);
    }
    setError('');
    try {
      const res = await api.getEntries(
        { station: 'studio', page: pageNum, page_size: PAGE_SIZE },
        signal,
      );
      if (signal?.aborted) return;
      setTotal(res.total);
      setProjects((prev) => (append ? [...prev, ...res.items] : res.items));
    } catch (err) {
      if (signal?.aborted) return;
      setError(err instanceof Error ? err.message : '加载项目列表失败');
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
        setLoadingMore(false);
      }
    }
  }, []);

  useEffect(() => {
    if (slug) return;
    const controller = new AbortController();
    void loadList(1, false, controller.signal);
    return () => controller.abort();
  }, [slug, loadList]);

  if (slug) {
    if (loading) {
      return (
        <div className="glass-card rounded-2xl p-10 text-center text-xs font-mono text-muted">
          正在打开项目档案...
        </div>
      );
    }
    if (error || !detail) {
      return (
        <m.div {...PAGE_TRANSITION} className="glass-card rounded-2xl p-10 text-center space-y-4">
          <h1 className="text-xl font-bold text-ink">{error || '没有找到该项目'}</h1>
          <p className="text-sm text-muted">该项目可能尚未公开或已归档为私密记录。</p>
          <Link
            to="/studio"
            className="inline-flex items-center gap-1.5 min-h-[38px] px-4 py-2 rounded-xl bg-ink text-canvas text-xs font-semibold"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> 返回作品列表
          </Link>
        </m.div>
      );
    }

    const repo = typeof detail.extra_meta.repo === 'string' ? detail.extra_meta.repo : null;
    const rawStack = detail.extra_meta.tech_stack ?? detail.extra_meta.stack;
    const stack = Array.isArray(rawStack) ? (rawStack as string[]) : [];

    return (
      <m.div {...PAGE_TRANSITION} className="space-y-6">
        <Link to="/studio" className="inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-life">
          <ArrowLeft className="w-3.5 h-3.5" /> 返回作品列表
        </Link>

        <header className="glass-card rounded-2xl p-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-mono text-life">PROJECT ARCHIVE · {toLocalDateIso(detail.occurred_at)}</span>
            {repo && (
              <a
                href={repo}
                target="_blank"
                rel="noreferrer"
                className="text-xs font-mono text-explore hover:underline inline-flex items-center gap-1"
              >
                查看源码仓库 <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-ink">{detail.title}</h1>
          <p className="text-sm text-muted">{detail.summary}</p>
          {stack.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {stack.map((s) => (
                <span key={s} className="px-2.5 py-0.5 rounded-full bg-surface-subtle border border-line text-xs font-mono text-ink">
                  {s}
                </span>
              ))}
            </div>
          )}
        </header>

        <article className="glass-card rounded-2xl p-6 sm:p-8">
          <SafeMarkdown content={detail.content_md} />
        </article>
      </m.div>
    );
  }

  return (
    <m.div {...PAGE_TRANSITION} className="space-y-6">
      <header>
        <span className="text-xs font-mono text-life inline-flex items-center gap-1.5">
          <Compass className="w-3.5 h-3.5" /> PROJECTS · 作品与实践归档
        </span>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink mt-1">
          动手作品与小实验
        </h1>
        <p className="text-sm text-muted mt-1">
          个人网站搭建、顺手小工具、创意想法与各种折腾记录，都按时间平静陈列在这里。
        </p>
      </header>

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
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {[0, 1].map((k) => (
            <div key={k} className="glass-card rounded-2xl p-6 h-40 animate-pulse bg-surface-subtle/60" />
          ))}
        </div>
      ) : projects.length === 0 ? (
        <div className="glass-card rounded-2xl p-10 text-center text-sm text-muted">
          暂无公开项目记录。
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {projects.map((p) => (
              <Link key={p.slug} to={`/studio/${p.slug}`} className="block">
                <TicketCard
                  badge={String(p.extra_meta.status ?? '项目')}
                  tone={p.extra_meta.badge ? 'explore' : 'life'}
                  date={p.occurred_at}
                  title={p.title}
                  summary={p.summary}
                  footerLeft={<span className="font-mono">{p.tags.map((t) => `#${t}`).join(' ')}</span>}
                  footerRight={<span className="font-semibold text-life">查看详情 →</span>}
                />
              </Link>
            ))}
          </div>

          {projects.length < total && (
            <div className="text-center pt-2">
              <button
                type="button"
                disabled={loadingMore}
                onClick={() => void loadList(Math.floor(projects.length / PAGE_SIZE) + 1, true)}
                className="min-h-[40px] px-5 py-2 rounded-xl border border-line bg-surface-solid hover:border-life text-xs font-semibold text-ink cursor-pointer disabled:opacity-60"
              >
                {loadingMore ? '正在加载更多...' : `加载更多（已显示 ${projects.length} / ${total}）`}
              </button>
            </div>
          )}
        </>
      )}
    </m.div>
  );
}
