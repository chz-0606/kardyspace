import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { m } from 'motion/react';
import { ArrowLeft, Lock, MailOpen, Plus, RefreshCw, Waves } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';
import { diffCalendarDays, getTodayIso, toLocalDateIso } from '@/lib/date';
import { PAGE_TRANSITION } from '@/lib/motion';
import { formatCnDate } from '@/lib/utils';
import { FlipCard } from '@/components/common/FlipCard';
import { SafeMarkdown } from '@/components/markdown/SafeMarkdown';
import type { PublicEntryDetail, PublicEntrySummary } from '@/types/api';

const PAGE_SIZE = 12;

/**
 * 随笔（/river 与 /river/:slug）
 * - 日常随笔 + 可翻转看背面的照片明信片 + 后端硬拦截的时光信封
 */
export default function RiverPage() {
  const { slug } = useParams();
  const { authenticated } = useAuth();
  const [entries, setEntries] = useState<PublicEntrySummary[]>([]);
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
        setError(err instanceof Error ? err.message : '加载随笔失败');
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
        { station: 'river', page: pageNum, page_size: PAGE_SIZE },
        signal,
      );
      if (signal?.aborted) return;
      setTotal(res.total);
      setEntries((prev) => (append ? [...prev, ...res.items] : res.items));
    } catch (err) {
      if (signal?.aborted) return;
      setError(err instanceof Error ? err.message : '加载随笔列表失败');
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
          正在打开这篇随笔...
        </div>
      );
    }
    if (error || !detail) {
      return (
        <m.div {...PAGE_TRANSITION} className="glass-card rounded-2xl p-10 text-center space-y-4">
          <h1 className="text-xl font-bold text-ink">{error || '没有找到这篇随笔'}</h1>
          <p className="text-sm text-muted">它可能已设为私密或尚未公开。</p>
          <Link
            to="/river"
            className="inline-flex items-center gap-1.5 min-h-[38px] px-4 py-2 rounded-xl bg-ink text-canvas text-xs font-semibold"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> 返回随笔列表
          </Link>
        </m.div>
      );
    }

    return (
      <m.div {...PAGE_TRANSITION} className="max-w-3xl mx-auto space-y-6">
        <Link to="/river" className="inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-life">
          <ArrowLeft className="w-3.5 h-3.5" /> 返回随笔列表
        </Link>

        <article className="glass-card rounded-2xl p-6 sm:p-8 space-y-5">
          <header className="space-y-2 pb-4 border-b border-line">
            <div className="flex items-center gap-2 text-xs font-mono text-life">
              <span>{detail.entry_type === 'letter' ? '时光信封' : '日常随笔'}</span>
              <span>· {formatCnDate(detail.occurred_at)}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-ink">{detail.title}</h1>
          </header>

          {detail.is_locked ? (
            <div className="rounded-2xl border border-dashed border-explore/40 bg-explore-soft/50 p-8 text-center space-y-2">
              <Lock className="w-8 h-8 text-explore mx-auto" />
              <h2 className="text-base font-bold text-ink">这封信尚未到拆封日期</h2>
              <p className="text-sm text-muted">
                封蜡将于 <strong className="font-mono text-explore">{formatCnDate(detail.unlock_at)}</strong>{' '}
                后由服务器自动解锁，当前正文不会下发。
              </p>
            </div>
          ) : (
            <>
              {detail.cover_url && (
                <img src={detail.cover_url} alt={detail.title} className="w-full rounded-xl border border-line" />
              )}
              <SafeMarkdown content={detail.content_md} />
            </>
          )}
        </article>
      </m.div>
    );
  }

  const todayIso = getTodayIso();

  return (
    <m.div {...PAGE_TRANSITION} className="space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <span className="text-xs font-mono text-life inline-flex items-center gap-1.5">
            <Waves className="w-3.5 h-3.5" /> JOURNAL · 日常随笔与信封
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink mt-1">
            日常随笔、明信片与时光信封
          </h1>
          <p className="text-sm text-muted mt-1">
            不急着赶路的时候记下的零星片刻，以及寄给未来某天的信。
          </p>
        </div>

        {authenticated && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Link
              to="/desk/write?new=essay"
              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-life-soft border border-life/30 text-life text-xs font-semibold inline-flex items-center gap-1 hover:opacity-90"
            >
              <Plus className="w-3.5 h-3.5" /> 写随笔
            </Link>
            <Link
              to="/desk/write?new=letter"
              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-explore-soft border border-explore/30 text-explore text-xs font-semibold inline-flex items-center gap-1 hover:opacity-90"
            >
              <Plus className="w-3.5 h-3.5" /> 封存信封
            </Link>
          </div>
        )}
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
            <div key={k} className="glass-card rounded-2xl p-6 h-56 animate-pulse bg-surface-subtle/60" />
          ))}
        </div>
      ) : entries.length === 0 ? (
        <div className="glass-card rounded-2xl p-10 text-center space-y-3">
          <p className="text-sm text-muted">还没有公开发布的日常随笔或时光信封。</p>
          {authenticated && (
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Link
                to="/desk/write?new=essay"
                className="min-h-[36px] px-4 py-1.5 rounded-xl bg-life-soft text-life text-xs font-semibold inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> 写第一篇随笔
              </Link>
              <Link
                to="/desk/write?new=letter"
                className="min-h-[36px] px-4 py-1.5 rounded-xl bg-explore-soft text-explore text-xs font-semibold inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> 封存时光信封
              </Link>
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-start">
            {entries.map((item) => {
              if (item.entry_type === 'letter') {
                const unlockDateIso = item.unlock_at ? toLocalDateIso(item.unlock_at) : null;
                const daysLeft = unlockDateIso ? Math.max(0, diffCalendarDays(todayIso, unlockDateIso)) : null;
                return (
                  <div key={item.slug} className="glass-card rounded-2xl p-6 flex flex-col justify-between gap-4">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between text-xs">
                        <span className="px-2.5 py-0.5 rounded-full bg-explore-soft text-explore font-semibold inline-flex items-center gap-1">
                          {item.is_locked ? <Lock className="w-3 h-3" /> : <MailOpen className="w-3 h-3" />}
                          {item.is_locked ? '未到拆封日 · 封蜡中' : '已到拆封日'}
                        </span>
                        <span className="font-mono text-muted">解锁日 {unlockDateIso || '待定'}</span>
                      </div>
                      <h2 className="text-lg font-bold text-ink">{item.title}</h2>
                      {item.is_locked ? (
                        <div className="rounded-xl border border-dashed border-explore/35 bg-explore-soft/45 p-4 space-y-1.5">
                          <div className="text-xs font-mono font-bold text-explore tabular-nums">
                            距离自动拆封还剩 {daysLeft ?? '若干'} 天
                          </div>
                          <p className="text-xs text-muted leading-relaxed">
                            这封信被封蜡保存在时光里，待解锁日期到达后由后端按服务器时间自动开启阅读。
                          </p>
                        </div>
                      ) : (
                        <p className="text-sm text-muted leading-relaxed">{item.summary}</p>
                      )}
                    </div>
                    <div className="pt-3 ticket-divider flex justify-between items-center text-xs">
                      <span className="font-mono text-muted">寄出：{toLocalDateIso(item.occurred_at)}</span>
                      {item.is_locked ? (
                        <span className="font-mono text-explore">封存中</span>
                      ) : (
                        <Link to={`/river/${item.slug}`} className="font-semibold text-life hover:underline">
                          拆开这封信 →
                        </Link>
                      )}
                    </div>
                  </div>
                );
              }

              if (item.cover_url) {
                const note = String(item.extra_meta.postcard_note ?? item.summary);
                const loc = String(item.extra_meta.postcard_location ?? '路上');
                return (
                  <FlipCard
                    key={item.slug}
                    frontHint="翻看明信片背面"
                    backHint="看正面画面"
                    front={
                      <div className="space-y-3">
                        <img
                          src={item.cover_url}
                          alt={item.title}
                          className="w-full h-44 object-cover rounded-xl border border-line"
                        />
                        <div className="space-y-1.5">
                          <div className="flex justify-between text-xs text-muted font-mono">
                            <span className="text-life font-semibold">日常明信片</span>
                            <span>{toLocalDateIso(item.occurred_at)}</span>
                          </div>
                          <Link to={`/river/${item.slug}`} className="block text-lg font-bold text-ink hover:text-life">
                            {item.title}
                          </Link>
                          <p className="text-sm text-muted line-clamp-2">{item.summary}</p>
                        </div>
                      </div>
                    }
                    back={
                      <div className="min-h-[250px] flex flex-col justify-between">
                        <div className="space-y-3">
                          <span className="text-xs font-mono text-explore">POSTCARD BACK · 明信片背面</span>
                          <p className="text-base font-serif leading-relaxed text-ink">“{note}”</p>
                        </div>
                        <div className="pt-3 ticket-divider flex items-center justify-between text-xs font-mono text-muted">
                          <span>📍 {loc}</span>
                          <Link to={`/river/${item.slug}`} className="text-life font-sans font-semibold hover:underline">
                            读完整随笔 →
                          </Link>
                        </div>
                      </div>
                    }
                  />
                );
              }

              return (
                <Link
                  key={item.slug}
                  to={`/river/${item.slug}`}
                  className="glass-card glass-card-interactive rounded-2xl p-6 block space-y-2"
                >
                  <div className="text-xs font-mono text-muted">{toLocalDateIso(item.occurred_at)}</div>
                  <h2 className="text-lg font-bold text-ink">{item.title}</h2>
                  <p className="text-sm text-muted">{item.summary}</p>
                </Link>
              );
            })}
          </div>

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
