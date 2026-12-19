import { lazy, Suspense, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { m } from 'motion/react';
import { ArrowLeft, Cpu, ExternalLink } from 'lucide-react';
import { api } from '@/lib/api';
import { PAGE_TRANSITION } from '@/lib/motion';
import { TicketCard } from '@/components/common/TicketCard';
import { SafeMarkdown } from '@/components/markdown/SafeMarkdown';
import type { PublicEntryDetail, PublicEntrySummary } from '@/types/api';

// ROS 2 Canvas 交互地图按需异步加载，绝不拖累非机器人页面
const RosMapCanvas = lazy(() =>
  import('@/components/widgets/RosMapCanvas').then((mod) => ({ default: mod.RosMapCanvas })),
);

/**
 * 工作室（/studio 与 /studio/:slug）
 * - 平等展示软件、课程、个人工具与硬件实验作品
 * - 若项目 extra_meta.widget === 'ros-map'，自动挂载 Nav2 规范 Canvas 寻路展板
 */
export default function StudioPage() {
  const { slug } = useParams();
  const [projects, setProjects] = useState<PublicEntrySummary[]>([]);
  const [detail, setDetail] = useState<PublicEntryDetail | null>(null);

  useEffect(() => {
    if (slug) {
      api.getEntryDetail(slug).then(setDetail);
    } else {
      setDetail(null);
      api.getEntries({ station: 'studio' }).then((res) => setProjects(res.items));
    }
  }, [slug]);

  if (slug && detail) {
    const repo = typeof detail.extra_meta.repo === 'string' ? detail.extra_meta.repo : null;
    const rawStack = detail.extra_meta.tech_stack ?? detail.extra_meta.stack;
    const stack = Array.isArray(rawStack) ? (rawStack as string[]) : [];
    const showRosMap =
      detail.extra_meta.widget === 'ros-map' || detail.slug.toLowerCase().includes('ros2');

    return (
      <m.div {...PAGE_TRANSITION} className="space-y-6">
        <Link to="/studio" className="inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-life">
          <ArrowLeft className="w-3.5 h-3.5" /> 返回项目列表
        </Link>

        <header className="glass-card rounded-2xl p-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-mono text-life">STUDIO PROJECT · {detail.occurred_at}</span>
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

        {showRosMap && (
          <Suspense fallback={<div className="glass-card rounded-2xl p-8 text-center text-xs text-muted">加载交互地图画布中...</div>}>
            <RosMapCanvas />
          </Suspense>
        )}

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
          <Cpu className="w-3.5 h-3.5" /> PROJECTS &amp; LAB · 项目与实验
        </span>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink mt-1">
          动手作品与交互小实验
        </h1>
        <p className="text-sm text-muted mt-1">
          软件工程课设、个人建站记录、以及偶尔手痒折腾的 ROS 2 与硬件实验都平等陈列在这里。
        </p>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {projects.map((p) => (
          <Link key={p.slug} to={`/studio/${p.slug}`} className="block">
            <TicketCard
              badge={String(p.extra_meta.status ?? '项目')}
              tone={p.extra_meta.widget ? 'explore' : 'life'}
              date={p.occurred_at}
              title={p.title}
              summary={p.summary}
              footerLeft={<span className="font-mono">{p.tags.map((t) => `#${t}`).join(' ')}</span>}
              footerRight={<span className="font-semibold text-life">进入展台 →</span>}
            />
          </Link>
        ))}
      </div>
    </m.div>
  );
}
