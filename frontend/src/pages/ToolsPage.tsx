import { Suspense, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { m } from 'motion/react';
import { ArrowLeft, ExternalLink, Wrench } from 'lucide-react';
import { api } from '@/lib/api';
import { PAGE_TRANSITION } from '@/lib/motion';
import { BUILTIN_TOOLS } from '@/tools/registry';
import type { PublicResource } from '@/types/api';

const RESOURCE_CATS = [
  ['all', '全部资源'],
  ['dev', '开发工具'],
  ['design', '设计与字体'],
  ['robotics', 'ROS 2 / 机器人'],
  ['photo', '摄影与后期'],
  ['reading', '方法与阅读'],
] as const;

/**
 * 工具铺（/tools 与 /tools/:toolKey）
 * - 上层：6 个独立懒加载的纯前端零后端微工具（打开后无需后端 API）
 * - 下层：带「我拿它干嘛 / 避坑点 / 状态」主观评语的共享资源库
 */
export default function ToolsPage() {
  const { toolKey } = useParams();
  const [resources, setResources] = useState<PublicResource[]>([]);
  const [cat, setCat] = useState<string>('all');

  useEffect(() => {
    api.getResources(cat).then(setResources);
  }, [cat]);

  // 具体微工具专注工作画布
  if (toolKey) {
    const activeTool = BUILTIN_TOOLS.find((t) => t.key === toolKey);
    if (!activeTool) {
      return (
        <div className="glass-card rounded-2xl p-8 text-center space-y-3">
          <p className="text-sm text-muted">没有找到名为 {toolKey} 的微工具。</p>
          <Link to="/tools" className="text-sm font-semibold text-life">
            ← 返回工具铺
          </Link>
        </div>
      );
    }
    const ToolComponent = activeTool.component;
    return (
      <m.div {...PAGE_TRANSITION} className="space-y-5">
        <Link to="/tools" className="inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-life">
          <ArrowLeft className="w-3.5 h-3.5" /> 返回工具与资源架
        </Link>
        <div className="glass-card rounded-2xl p-5 sm:p-7 space-y-5">
          <header className="border-b border-line pb-4 space-y-1">
            <span className="text-xs font-mono text-explore">{activeTool.tag} · 纯前端本地运行</span>
            <h1 className="text-2xl font-bold text-ink">{activeTool.title}</h1>
            <p className="text-sm text-muted">{activeTool.summary}</p>
          </header>
          <Suspense fallback={<div className="py-10 text-center text-xs text-muted">加载微工具模块中...</div>}>
            <ToolComponent />
          </Suspense>
        </div>
      </m.div>
    );
  }

  return (
    <m.div {...PAGE_TRANSITION} className="space-y-8">
      <header>
        <span className="text-xs font-mono text-explore inline-flex items-center gap-1.5">
          <Wrench className="w-3.5 h-3.5" /> TOOLS &amp; RESOURCES · 工具与资源
        </span>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink mt-1">
          自造微工具架与共享弹药库
        </h1>
        <p className="text-sm text-muted mt-1">
          上面是自己高频会用到的纯前端零后端小工具；下面是附带真实避坑评语的精选资源。
        </p>
      </header>

      {/* 上层：自造微工具网格 */}
      <section className="space-y-3">
        <h2 className="text-base font-bold text-ink">自造微工具（点开即用）</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {BUILTIN_TOOLS.map((tool) => (
            <Link
              key={tool.key}
              to={`/tools/${tool.key}`}
              className="glass-card glass-card-interactive rounded-2xl p-5 flex flex-col justify-between gap-3"
            >
              <div className="space-y-2">
                <span
                  className={`inline-block text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                    tool.tone === 'explore' ? 'bg-explore-soft text-explore' : 'bg-life-soft text-life'
                  }`}
                >
                  {tool.tag}
                </span>
                <h3 className="text-base font-bold text-ink">{tool.title}</h3>
                <p className="text-xs text-muted leading-relaxed">{tool.summary}</p>
              </div>
              <div className="pt-2.5 ticket-divider flex items-center justify-between text-xs font-medium text-ink">
                <span className="font-mono text-muted">零后端依赖</span>
                <span className="text-life">打开使用 →</span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* 下层：带主观评语的共享资源库 */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-bold text-ink">精选共享资源</h2>
          <div className="flex flex-wrap gap-1.5 text-xs">
            {RESOURCE_CATS.map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setCat(key)}
                className={`px-3 py-1 rounded-full border cursor-pointer ${
                  cat === key
                    ? 'bg-ink text-canvas border-ink font-semibold'
                    : 'border-line bg-surface text-muted hover:text-ink'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {resources.map((res) => (
            <a
              key={res.id}
              href={res.url}
              target="_blank"
              rel="noreferrer"
              className="glass-card glass-card-interactive rounded-2xl p-5 block space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-base font-bold text-ink">{res.name}</h3>
                <span className="inline-flex items-center gap-1 text-xs font-mono text-life shrink-0">
                  {res.status === 'using' ? '主力在用' : '备选'} <ExternalLink className="w-3.5 h-3.5" />
                </span>
              </div>
              {res.my_take && (
                <p className="text-xs text-ink leading-relaxed">
                  <strong className="text-muted font-medium">我拿它干嘛：</strong>
                  {res.my_take}
                </p>
              )}
              {res.tips && (
                <p className="text-xs text-muted leading-relaxed">
                  <strong className="text-explore font-medium">避坑/建议：</strong>
                  {res.tips}
                </p>
              )}
            </a>
          ))}
        </div>
      </section>
    </m.div>
  );
}
