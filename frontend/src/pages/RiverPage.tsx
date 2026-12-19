import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { m } from 'motion/react';
import { ArrowLeft, Lock, MailOpen, Waves } from 'lucide-react';
import { api } from '@/lib/api';
import { PAGE_TRANSITION } from '@/lib/motion';
import { formatCnDate } from '@/lib/utils';
import { FlipCard } from '@/components/common/FlipCard';
import { SafeMarkdown } from '@/components/markdown/SafeMarkdown';
import type { PublicEntryDetail, PublicEntrySummary } from '@/types/api';

/**
 * 河堤（/river 与 /river/:slug）
 * - 日常随笔 + 可翻转看背面的照片明信片 + 后端硬拦截的时光信封
 */
export default function RiverPage() {
  const { slug } = useParams();
  const [entries, setEntries] = useState<PublicEntrySummary[]>([]);
  const [detail, setDetail] = useState<PublicEntryDetail | null>(null);

  useEffect(() => {
    if (slug) {
      api.getEntryDetail(slug).then(setDetail);
    } else {
      setDetail(null);
      api.getEntries({ station: 'river' }).then((res) => setEntries(res.items));
    }
  }, [slug]);

  if (slug && detail) {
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

  return (
    <m.div {...PAGE_TRANSITION} className="space-y-6">
      <header>
        <span className="text-xs font-mono text-life inline-flex items-center gap-1.5">
          <Waves className="w-3.5 h-3.5" /> JOURNAL · 日常随笔与信封
        </span>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink mt-1">
          校园日常、明信片与时光信封
        </h1>
        <p className="text-sm text-muted mt-1">
          不急着赶路的时候记下的零星片刻，以及寄给未来某天的信。
        </p>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-start">
        {entries.map((item) => {
          // 时光信封：未解锁显示封蜡卡片，已解锁可拆封阅读
          if (item.entry_type === 'letter') {
            const daysLeft = item.unlock_at
              ? Math.max(0, Math.ceil((new Date(item.unlock_at).getTime() - Date.now()) / 86400_000))
              : null;
            return (
              <div key={item.slug} className="glass-card rounded-2xl p-6 flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="px-2.5 py-0.5 rounded-full bg-explore-soft text-explore font-semibold inline-flex items-center gap-1">
                      {item.is_locked ? <Lock className="w-3 h-3" /> : <MailOpen className="w-3 h-3" />}
                      {item.is_locked ? '未到拆封日 · 封蜡中' : '已到拆封日'}
                    </span>
                    <span className="font-mono text-muted">解锁日 {item.unlock_at?.slice(0, 10)}</span>
                  </div>
                  <h2 className="text-lg font-bold text-ink">{item.title}</h2>
                  {item.is_locked ? (
                    <div className="rounded-xl border border-dashed border-explore/35 bg-explore-soft/45 p-4 space-y-1.5">
                      <div className="text-xs font-mono font-bold text-explore tabular-nums">
                        ⏳ 距离自动拆封还剩 {daysLeft ?? '若干'} 天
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
                  <span className="font-mono text-muted">寄出：{item.occurred_at}</span>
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

          // 带照片的日常随笔：呈现为可翻转看背面的明信片
          if (item.cover_url) {
            const note = String(item.extra_meta.postcard_note ?? item.summary);
            const loc = String(item.extra_meta.postcard_location ?? '校园');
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
                        <span className="text-life font-semibold">河堤明信片</span>
                        <span>{item.occurred_at}</span>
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
            <Link key={item.slug} to={`/river/${item.slug}`} className="glass-card glass-card-interactive rounded-2xl p-6 block space-y-2">
              <div className="text-xs font-mono text-muted">{item.occurred_at}</div>
              <h2 className="text-lg font-bold text-ink">{item.title}</h2>
              <p className="text-sm text-muted">{item.summary}</p>
            </Link>
          );
        })}
      </div>
    </m.div>
  );
}
