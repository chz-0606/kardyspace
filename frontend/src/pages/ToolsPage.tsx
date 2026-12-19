import { Suspense, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { m } from 'motion/react';
import {
  ArrowLeft,
  Bookmark,
  ExternalLink,
  Lock,
  Pin,
  Plus,
  Send,
  Wrench,
} from 'lucide-react';
import { api } from '@/lib/api';
import { PAGE_TRANSITION } from '@/lib/motion';
import { useAuth } from '@/hooks/useAuth';
import { BUILTIN_TOOLS } from '@/tools/registry';
import type { OwnerResource, PublicResource } from '@/types/api';

const RESOURCE_CATS = [
  ['all', '全部'],
  ['dev', '开发'],
  ['design', '设计'],
  ['life', '生活'],
  ['ai', 'AI'],
  ['media', '影音'],
  ['photo', '摄影'],
  ['reading', '阅读'],
  ['other', '其他'],
] as const;

const STATUS_LABELS: Record<PublicResource['status'], string> = {
  using: '主力在用',
  occasional: '偶尔备选',
  archived: '已归档',
};

/**
 * 工具与公私快捷书签舱（/tools 与 /tools/:toolKey）v2
 * - 工具详情页不再多余请求资源接口
 * - 书签舱支持公私双层（登录后自动解锁私人置顶书签磁贴）+ 状态与分类双重筛选
 */
export default function ToolsPage() {
  const { toolKey } = useParams();
  const { authenticated } = useAuth();
  const [resources, setResources] = useState<(PublicResource & { visibility?: 'public' | 'private' })[]>([]);
  const [cat, setCat] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | PublicResource['status']>('all');
  const [showPrivateOnly, setShowPrivateOnly] = useState(false);

  // 仅在列表页拉取书签资源；登出瞬间立即清除私人书签并取消过期请求
  useEffect(() => {
    if (toolKey) return;
    const controller = new AbortController();
    if (!authenticated) {
      setShowPrivateOnly(false);
      setResources((prev) => prev.filter((r) => r.visibility !== 'private'));
    }
    const req = authenticated
      ? api.getOwnerResources()
      : api.getResources(undefined, controller.signal);
    req
      .then((list) => {
        if (!controller.signal.aborted) setResources(list as OwnerResource[]);
      })
      .catch(() => {
        if (!controller.signal.aborted && !authenticated) setResources([]);
      });
    return () => controller.abort();
  }, [toolKey, authenticated]);

  const safeResources = useMemo(
    () => (authenticated ? resources : resources.filter((r) => r.visibility !== 'private')),
    [resources, authenticated],
  );

  const pinnedBookmarks = useMemo(
    () => safeResources.filter((r) => r.is_pinned),
    [safeResources],
  );

  const filteredResources = useMemo(
    () =>
      safeResources.filter((r) => {
        if (showPrivateOnly && r.visibility !== 'private') return false;
        if (cat !== 'all' && r.category !== cat) return false;
        if (statusFilter !== 'all' && r.status !== statusFilter) return false;
        return true;
      }),
    [safeResources, cat, statusFilter, showPrivateOnly],
  );

  // 具体微工具专注画布
  if (toolKey) {
    const activeTool = BUILTIN_TOOLS.find((t) => t.key === toolKey);
    if (!activeTool) {
      return (
        <div className="glass-card rounded-2xl p-8 text-center space-y-3">
          <p className="text-sm text-muted">没有找到名为 {toolKey} 的微工具。</p>
          <Link to="/tools" className="text-sm font-semibold text-life">
            ← 返回工具与书签舱
          </Link>
        </div>
      );
    }
    const ToolComponent = activeTool.component;
    return (
      <m.div {...PAGE_TRANSITION} className="space-y-5">
        <Link to="/tools" className="inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-life">
          <ArrowLeft className="w-3.5 h-3.5" /> 返回工具与书签舱
        </Link>
        <div className="glass-card rounded-3xl p-5 sm:p-7 space-y-5">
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
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1">
          <span className="text-xs font-mono text-explore inline-flex items-center gap-1.5">
            <Wrench className="w-3.5 h-3.5" /> TOOLS &amp; BOOKMARK DOCK · 工具与书签舱
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink">
            快捷书签舱、微工具与宝藏库
          </h1>
          <p className="text-sm text-muted">
            {authenticated
              ? '已解锁你的私人置顶快捷入口；点右侧随时增删改书签与共享资源。'
              : '常用精选宝藏网站 + 纯浏览器零后端微工具，打开即用不上传本地数据。'}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Link
            to="/drop"
            className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-explore/35 bg-explore-soft/50 text-explore text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Send className="w-3.5 h-3.5" /> 云中转站
          </Link>
          {authenticated && (
            <Link
              to="/desk/resources"
              className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-ink text-canvas text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" /> 管理书签
            </Link>
          )}
        </div>
      </header>

      {/* 1. 置顶快捷书签磁贴矩阵（个人专属起始页体验） */}
      {pinnedBookmarks.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-ink inline-flex items-center gap-1.5">
              <Pin className="w-4 h-4 text-life" /> 置顶快捷磁贴
              {authenticated && (
                <span className="text-[11px] font-normal text-muted">（含仅自己可见的私人入口）</span>
              )}
            </h2>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {pinnedBookmarks.map((b) => (
              <a
                key={b.id}
                href={b.url}
                target="_blank"
                rel="noreferrer"
                className="glass-card glass-card-interactive rounded-2xl p-3.5 flex flex-col justify-between gap-2 group"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-sm font-bold text-ink group-hover:text-life line-clamp-1">{b.name}</span>
                  {b.visibility === 'private' ? (
                    <Lock className="w-3.5 h-3.5 text-explore shrink-0" />
                  ) : (
                    <ExternalLink className="w-3.5 h-3.5 text-muted shrink-0" />
                  )}
                </div>
                {b.my_take && <p className="text-[11px] text-muted line-clamp-1">{b.my_take}</p>}
              </a>
            ))}
          </div>
        </section>
      )}

      {/* 2. 纯前端零后端微工具网格 */}
      <section className="space-y-3">
        <h2 className="text-base font-bold text-ink">自造微工具（纯前端本地运行）</h2>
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

      {/* 3. 全部书签与带主观评语的共享资源库 */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-bold text-ink inline-flex items-center gap-1.5">
            <Bookmark className="w-4 h-4 text-explore" /> 全部书签与宝藏资源（{filteredResources.length}）
          </h2>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            {authenticated && (
              <button
                type="button"
                onClick={() => setShowPrivateOnly((v) => !v)}
                className={`px-2.5 py-1 rounded-full border inline-flex items-center gap-1 cursor-pointer ${
                  showPrivateOnly
                    ? 'bg-explore-soft border-explore/35 text-explore font-semibold'
                    : 'border-line bg-surface text-muted hover:text-ink'
                }`}
              >
                <Lock className="w-3 h-3" /> 只看私人书签
              </button>
            )}
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | PublicResource['status'])}
              aria-label="按使用状态筛选"
              className="rounded-full border border-line bg-surface-solid px-3 py-1 text-ink"
            >
              <option value="all">全部状态</option>
              <option value="using">主力在用</option>
              <option value="occasional">偶尔备选</option>
              <option value="archived">已归档</option>
            </select>
          </div>
        </div>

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

        {filteredResources.length === 0 ? (
          <div className="glass-card rounded-2xl p-8 text-center text-xs text-muted">
            当前筛选条件下暂无书签资源。
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredResources.map((res) => (
              <a
                key={res.id}
                href={res.url}
                target="_blank"
                rel="noreferrer"
                className="glass-card glass-card-interactive rounded-2xl p-5 block space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <h3 className="text-base font-bold text-ink truncate">{res.name}</h3>
                    {res.visibility === 'private' && (
                      <span className="px-1.5 py-0.5 rounded bg-explore-soft text-explore text-[10px] font-semibold inline-flex items-center gap-0.5 shrink-0">
                        <Lock className="w-2.5 h-2.5" /> 私人
                      </span>
                    )}
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-mono text-life shrink-0">
                    {STATUS_LABELS[res.status] ?? res.status} <ExternalLink className="w-3.5 h-3.5" />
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
        )}
      </section>
    </m.div>
  );
}
