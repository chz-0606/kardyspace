import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { Command } from 'cmdk';
import { m } from 'motion/react';
import {
  CalendarDays,
  Camera,
  Compass,
  ExternalLink,
  FileText,
  Film,
  Lock,
  Search,
  Send,
  Wrench,
  X,
} from 'lucide-react';
import { STATIONS } from '@/config/site';
import { api } from '@/lib/api';
import { SPRING_SNAPPY } from '@/lib/motion';
import { useAuth } from '@/hooks/useAuth';
import { BUILTIN_TOOLS } from '@/tools/registry';
import type { SearchResultGroup } from '@/types/api';

interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const QUICK_ROUTES = [
  ...STATIONS.map((s) => ({ label: s.name, sub: s.subtitle, route: s.route })),
  { label: '多元私藏架', sub: '电影 · 番剧 · 书籍 · 游戏', route: '/shelf' },
  { label: '跨设备云中转', sub: '文本剪贴板 · 4位提取码', route: '/drop' },
];

/**
 * 全局快捷搜索面板（v2）
 * - 修复 P0-3：空输入绝不发远程请求（消除 422），仅展示本地快捷导航与微工具
 * - 修复 P0-10：关闭或退出登录立即清空缓存结果，绝不残留私人内容
 * - 站主搜到草稿/私密条目时直接跳后台编辑定位，不跳公开 404
 */
export function CommandPalette({ open, onOpenChange }: CommandPaletteProps) {
  const navigate = useNavigate();
  const { authenticated } = useAuth();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResultGroup | null>(null);
  const [searchError, setSearchError] = useState('');

  // 登录态变化或关闭面板立即清理历史结果，防止登出后残留私密数据
  useEffect(() => {
    if (!open || !authenticated) {
      setResults(null);
      setSearchError('');
    }
    if (!open) {
      setQuery('');
    }
  }, [open, authenticated]);

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim().slice(0, 200);
    if (!trimmed) {
      setResults(null);
      setSearchError('');
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setSearchError('');
      api
        .search(trimmed, authenticated, controller.signal)
        .then((res) => {
          if (!controller.signal.aborted) setResults(res);
        })
        .catch((err) => {
          if (!controller.signal.aborted) {
            setResults(null);
            setSearchError(err instanceof Error ? err.message : '搜索服务暂时不可用');
          }
        });
    }, 150);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [open, query, authenticated]);

  if (!open || typeof document === 'undefined') return null;

  const go = (route: string) => {
    onOpenChange(false);
    navigate(route);
  };

  const kw = query.trim().toLowerCase();

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4 bg-black/35 backdrop-blur-xs"
      onClick={() => onOpenChange(false)}
      role="dialog"
      aria-modal="true"
      aria-label="全站快速搜索"
    >
      <m.div
        initial={{ opacity: 0, scale: 0.96, y: -8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={SPRING_SNAPPY}
        className="w-full max-w-xl rounded-2xl border border-line bg-surface-solid shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <Command label="全站快速搜索" shouldFilter={false}>
          <div className="flex items-center gap-2.5 px-4 py-3 border-b border-line">
            <Search className="w-4 h-4 text-muted shrink-0" />
            <Command.Input
              autoFocus
              value={query}
              onValueChange={setQuery}
              placeholder="搜板块、文章、私藏、摄影胶卷、书签或微工具..."
              className="w-full bg-transparent text-sm text-ink placeholder:text-muted outline-none"
            />
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              aria-label="关闭搜索面板"
              className="p-1.5 rounded-lg text-muted hover:text-ink hover:bg-surface-subtle cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <Command.List className="max-h-[60vh] overflow-y-auto p-2 space-y-2 text-sm">
            {searchError && (
              <div className="px-3 py-2 rounded-xl bg-explore-soft text-explore text-xs">{searchError}</div>
            )}

            <Command.Empty className="py-8 text-center text-xs text-muted">
              没有找到匹配的内容，换个关键词试试？
            </Command.Empty>

            {/* 快捷板块直达 */}
            <Command.Group
              heading="板块直达"
              className="[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-mono [&_[cmdk-group-heading]]:text-muted"
            >
              {QUICK_ROUTES.filter(
                (s) => !kw || s.label.toLowerCase().includes(kw) || s.sub.toLowerCase().includes(kw),
              ).map((s) => (
                <Command.Item
                  key={s.route}
                  onSelect={() => go(s.route)}
                  className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl cursor-pointer text-ink data-[selected=true]:bg-life-soft data-[selected=true]:text-life"
                >
                  <span className="flex items-center gap-2.5">
                    {s.route === '/drop' ? (
                      <Send className="w-4 h-4 opacity-75" />
                    ) : s.route === '/shelf' ? (
                      <Film className="w-4 h-4 opacity-75" />
                    ) : (
                      <Compass className="w-4 h-4 opacity-75" />
                    )}
                    <span className="font-medium">{s.label}</span>
                    <span className="text-xs text-muted">{s.sub}</span>
                  </span>
                  <span className="text-xs font-mono text-muted">{s.route}</span>
                </Command.Item>
              ))}
            </Command.Group>

            {/* 纯前端微工具 */}
            <Command.Group
              heading="纯前端微工具"
              className="[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-mono [&_[cmdk-group-heading]]:text-muted"
            >
              {BUILTIN_TOOLS.filter(
                (t) => !kw || t.title.toLowerCase().includes(kw) || t.summary.toLowerCase().includes(kw),
              ).map((t) => (
                <Command.Item
                  key={t.key}
                  onSelect={() => go(`/tools/${t.key}`)}
                  className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl cursor-pointer text-ink data-[selected=true]:bg-explore-soft data-[selected=true]:text-explore"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Wrench className="w-4 h-4 opacity-75 shrink-0" />
                    <span className="font-medium truncate">{t.title}</span>
                  </span>
                  <span className="text-xs text-muted shrink-0">{t.tag}</span>
                </Command.Item>
              ))}
            </Command.Group>

            {/* 笔记 / 随笔 / 项目（站主草稿/私密直接进后台编辑） */}
            {results && results.entries.length > 0 && (
              <Command.Group
                heading="笔记、随笔与项目"
                className="[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-mono [&_[cmdk-group-heading]]:text-muted"
              >
                {results.entries.map((entry) => {
                  const isPrivateOrDraft =
                    entry.visibility === 'private' || entry.publish_status === 'draft';
                  const target =
                    authenticated && isPrivateOrDraft && entry.edit_route ? entry.edit_route : entry.route;
                  return (
                    <Command.Item
                      key={`${entry.id ?? entry.slug}`}
                      onSelect={() => go(target)}
                      className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl cursor-pointer text-ink data-[selected=true]:bg-life-soft"
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <FileText className="w-4 h-4 opacity-75 shrink-0" />
                        <span className="truncate font-medium">{entry.title}</span>
                      </span>
                      <span className="text-xs font-mono text-muted shrink-0 uppercase">
                        {isPrivateOrDraft ? '后台编辑' : entry.entry_type}
                      </span>
                    </Command.Item>
                  );
                })}
              </Command.Group>
            )}

            {/* 多元私藏架 */}
            {results?.shelf && results.shelf.length > 0 && (
              <Command.Group
                heading="多元兴趣私藏架"
                className="[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-mono [&_[cmdk-group-heading]]:text-muted"
              >
                {results.shelf.map((s) => (
                  <Command.Item
                    key={s.id}
                    onSelect={() => go(s.route || '/shelf')}
                    className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl cursor-pointer text-ink data-[selected=true]:bg-life-soft"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Film className="w-4 h-4 opacity-75 shrink-0" />
                      <span className="truncate font-medium">{s.title}</span>
                    </span>
                    <span className="text-xs font-mono text-muted shrink-0 uppercase">{s.category}</span>
                  </Command.Item>
                ))}
              </Command.Group>
            )}

            {/* 摄影胶卷 */}
            {results && results.rolls.length > 0 && (
              <Command.Group
                heading="摄影胶卷"
                className="[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-mono [&_[cmdk-group-heading]]:text-muted"
              >
                {results.rolls.map((roll) => (
                  <Command.Item
                    key={roll.slug}
                    onSelect={() =>
                      go(authenticated && roll.visibility === 'private' ? '/desk/photos' : roll.route)
                    }
                    className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl cursor-pointer text-ink data-[selected=true]:bg-life-soft"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Camera className="w-4 h-4 opacity-75 shrink-0" />
                      <span className="truncate font-medium">{roll.title}</span>
                    </span>
                    <span className="text-xs text-muted shrink-0">{roll.location}</span>
                  </Command.Item>
                ))}
              </Command.Group>
            )}

            {/* 书签与共享资源 */}
            {results && results.resources.length > 0 && (
              <Command.Group
                heading="书签与共享资源"
                className="[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-mono [&_[cmdk-group-heading]]:text-muted"
              >
                {results.resources.map((res) => (
                  <Command.Item
                    key={res.id}
                    onSelect={() => {
                      onOpenChange(false);
                      window.open(res.url, '_blank', 'noopener,noreferrer');
                    }}
                    className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl cursor-pointer text-ink data-[selected=true]:bg-surface-subtle"
                  >
                    <span className="truncate font-medium">{res.name}</span>
                    <ExternalLink className="w-3.5 h-3.5 text-muted shrink-0" />
                  </Command.Item>
                ))}
              </Command.Group>
            )}

            {/* 站主日历 */}
            {authenticated && results?.calendar && results.calendar.length > 0 && (
              <Command.Group
                heading="我的日程（仅站主）"
                className="[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-mono [&_[cmdk-group-heading]]:text-life"
              >
                {results.calendar.map((c) => (
                  <Command.Item
                    key={c.id}
                    onSelect={() => go(c.route || '/desk/calendar')}
                    className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl cursor-pointer text-ink data-[selected=true]:bg-life-soft"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <CalendarDays className="w-4 h-4 text-life shrink-0" />
                      <span className="truncate font-medium">{c.title}</span>
                    </span>
                    {c.plan_date && (
                      <span className="text-xs font-mono text-muted shrink-0">{c.plan_date}</span>
                    )}
                  </Command.Item>
                ))}
              </Command.Group>
            )}

            {/* 站主照片直达 */}
            {authenticated && results?.photos && results.photos.length > 0 && (
              <Command.Group
                heading="摄影档案（仅站主）"
                className="[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-mono [&_[cmdk-group-heading]]:text-life"
              >
                {results.photos.map((p) => (
                  <Command.Item
                    key={p.id}
                    onSelect={() => go(p.route || '/desk/photos')}
                    className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl cursor-pointer text-ink data-[selected=true]:bg-life-soft"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Camera className="w-4 h-4 text-life shrink-0" />
                      <span className="truncate font-medium">{p.title}</span>
                    </span>
                    {p.series_tag && (
                      <span className="text-xs text-muted shrink-0">{p.series_tag}</span>
                    )}
                  </Command.Item>
                ))}
              </Command.Group>
            )}

            {/* 私人储物间 */}
            {authenticated && results?.vault && results.vault.length > 0 && (
              <Command.Group
                heading="私人储物间（仅站主可见）"
                className="[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-mono [&_[cmdk-group-heading]]:text-explore"
              >
                {results.vault.map((v) => (
                  <Command.Item
                    key={v.id}
                    onSelect={() => go(v.edit_route || `/desk/vault?id=${v.id}`)}
                    className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl cursor-pointer text-ink data-[selected=true]:bg-explore-soft"
                  >
                    <Lock className="w-4 h-4 text-explore shrink-0" />
                    <span className="truncate font-medium">{v.title}</span>
                  </Command.Item>
                ))}
              </Command.Group>
            )}
          </Command.List>
        </Command>
      </m.div>
    </div>,
    document.body,
  );
}
