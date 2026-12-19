import { useCallback, useEffect, useState } from 'react';
import { m } from 'motion/react';
import { ExternalLink, MapPin, RefreshCw, Sparkles } from 'lucide-react';
import { api } from '@/lib/api';
import { PAGE_TRANSITION } from '@/lib/motion';
import { formatCnDate } from '@/lib/utils';
import { FlipCard } from '@/components/common/FlipCard';
import { PwmLedWidget } from '@/components/widgets/PwmLedWidget';
import type { PublicProfile } from '@/types/api';

/**
 * 关于页（/start）：立体名片 + /now 近况 + /uses 日常装备
 */
export default function StartAboutPage() {
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError('');
    try {
      const data = await api.getProfile(signal);
      if (!signal?.aborted) setProfile(data);
    } catch (err) {
      if (!signal?.aborted) setError(err instanceof Error ? err.message : '加载个人资料失败');
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="glass-card rounded-2xl p-8 h-48 animate-pulse bg-surface-subtle/60" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[0, 1, 2].map((k) => (
            <div key={k} className="glass-card rounded-2xl p-6 h-40 animate-pulse bg-surface-subtle/60" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="glass-card rounded-2xl p-10 text-center space-y-3">
        <p className="text-sm text-explore">{error || '暂时无法获取个人资料'}</p>
        <button
          type="button"
          onClick={() => void load()}
          className="min-h-[38px] px-4 py-1.5 rounded-xl bg-ink text-canvas text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" /> 重新加载
        </button>
      </div>
    );
  }

  const highlightTags =
    profile.uses.length > 0
      ? profile.uses.map((u) => u.category).slice(0, 4)
      : ['日常记录', '灵感收藏', '顺手工具', '好奇心档案'];

  return (
    <m.div {...PAGE_TRANSITION} className="space-y-6">
      <header className="space-y-1">
        <span className="text-xs font-mono text-life">ABOUT · 关于我与 /NOW /USES</span>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink">关于 {profile.name}</h1>
        <p className="text-sm text-muted">{profile.tagline}</p>
      </header>

      {/* 上层 Bento：左立体翻转名片 + 右 /now 近况 */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <FlipCard
          className="lg:col-span-6"
          frontHint="翻到名片背面"
          backHint="回到正面"
          front={
            <div className="space-y-4">
              <div className="flex items-center gap-3.5">
                <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-life to-explore text-white flex items-center justify-center font-mono text-xl font-bold shadow-md">
                  {profile.name.slice(0, 1).toUpperCase()}
                </div>
                <div>
                  <h2 className="text-xl font-bold text-ink">{profile.name}</h2>
                  <p className="text-xs text-muted inline-flex items-center gap-1 mt-0.5">
                    <MapPin className="w-3.5 h-3.5 text-life" /> {profile.location}
                  </p>
                </div>
              </div>
              <p className="text-sm text-muted leading-relaxed">{profile.bio}</p>
              <div className="flex flex-wrap gap-2 text-xs">
                {highlightTags.map((tag) => (
                  <span key={tag} className="px-2.5 py-1 rounded-full bg-surface-subtle border border-line text-ink">
                    {tag}
                  </span>
                ))}
              </div>
            </div>
          }
          back={
            <div className="space-y-4">
              <div>
                <div className="text-xs font-mono text-explore">CONTACT &amp; LINKS · 找到我</div>
                <h2 className="text-lg font-bold text-ink mt-1">欢迎顺路来打个招呼</h2>
              </div>
              <div className="space-y-2">
                {profile.links.map((link) => (
                  <a
                    key={link.label}
                    href={link.url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-surface-subtle hover:bg-life-soft border border-line text-sm transition-colors"
                  >
                    <span className="font-medium text-ink">{link.label}</span>
                    <span className="font-mono text-xs text-muted inline-flex items-center gap-1">
                      {link.handle} <ExternalLink className="w-3.5 h-3.5" />
                    </span>
                  </a>
                ))}
              </div>
            </div>
          }
        />

        {/* /now 此刻在做 */}
        <div className="lg:col-span-6 glass-card rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-life">
                <Sparkles className="w-3.5 h-3.5" /> /NOW · 最近在忙什么
              </span>
              <span className="font-mono text-muted">更新于 {formatCnDate(profile.now.updated_at)}</span>
            </div>
            <h2 className="text-lg font-bold text-ink leading-snug">{profile.now.headline}</h2>
            <ul className="space-y-2 text-sm text-muted">
              {profile.now.focus.map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-explore mt-2 shrink-0" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
          <p className="text-xs text-muted pt-3 ticket-divider">
            灵感来自 Derek Sivers 的 /now 页——随时记录当下真正花精力的事，而不是一成不变的自我介绍。
          </p>
        </div>
      </section>

      {/* 小彩蛋互动 */}
      <PwmLedWidget />

      {/* /uses 日常装备清单 */}
      <section className="space-y-4">
        <div>
          <span className="text-xs font-mono text-explore">/USES · 我的日常装备</span>
          <h2 className="text-xl font-bold text-ink mt-0.5">平时创作、记录与生活里常用的工具</h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {profile.uses.map((group) => (
            <div key={group.category} className="glass-card rounded-2xl p-5 space-y-3.5">
              <h3 className="text-sm font-bold text-ink pb-2 border-b border-line">{group.category}</h3>
              <ul className="space-y-3">
                {group.items.map((item) => (
                  <li key={item.name} className="space-y-0.5">
                    <div className="text-sm font-semibold text-ink">{item.name}</div>
                    <div className="text-xs font-mono text-life">{item.detail}</div>
                    {item.note && <p className="text-xs text-muted leading-relaxed">{item.note}</p>}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>
    </m.div>
  );
}
