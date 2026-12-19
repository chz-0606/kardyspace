import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Command } from 'cmdk';
import {
  Camera,
  Compass,
  FileText,
  Lock,
  Search,
  Wrench,
  ExternalLink,
  X,
} from 'lucide-react';
import { STATIONS } from '@/config/site';
import { api } from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';
import { BUILTIN_TOOLS } from '@/tools/registry';
import type { SearchResultGroup } from '@/types/api';

interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * 全局全城检票搜索面板（基于 cmdk）
 * - 未登录仅搜公开站点、笔记/TIL、摄影胶卷、内置工具与公开资源
 * - 站主登录后自动合并检索私人储物间与草稿
 */
export function CommandPalette({ open, onOpenChange }: CommandPaletteProps) {
  const navigate = useNavigate();
  const { authenticated } = useAuth();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResultGroup | null>(null);

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      api
        .search(query, authenticated)
        .then((res) => {
          if (!cancelled) setResults(res);
        })
        .catch(() => {
          if (!cancelled) setResults(null);
        });
    }, 120);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [open, query, authenticated]);

  if (!open) return null;

  const go = (route: string) => {
    onOpenChange(false);
    navigate(route);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4 bg-black/35 backdrop-blur-xs"
      onClick={() => onOpenChange(false)}
      role="dialog"
      aria-modal="true"
      aria-label="全城快速搜索"
    >
      <div
        className="w-full max-w-xl rounded-2xl border border-line bg-surface-solid shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <Command label="全城快速搜索" shouldFilter={false}>
          <div className="flex items-center gap-2.5 px-4 py-3 border-b border-line">
            <Search className="w-4 h-4 text-muted shrink-0" />
            <Command.Input
              autoFocus
              value={query}
              onValueChange={setQuery}
              placeholder="搜站点、笔记、TIL、摄影胶卷或微工具..."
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
            <Command.Empty className="py-8 text-center text-xs text-muted">
              没有找到匹配的内容，换个关键词试试？
            </Command.Empty>

            {/* 快速跳站点 */}
            <Command.Group
              heading="城市站点"
              className="[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-mono [&_[cmdk-group-heading]]:text-muted"
            >
              {STATIONS.filter(
                (s) => !query.trim() || s.name.includes(query) || s.subtitle.toLowerCase().includes(query.toLowerCase()),
              ).map((s) => (
                <Command.Item
                  key={s.id}
                  onSelect={() => go(s.route)}
                  className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl cursor-pointer text-ink data-[selected=true]:bg-life-soft data-[selected=true]:text-life"
                >
                  <span className="flex items-center gap-2.5">
                    <Compass className="w-4 h-4 opacity-75" />
                    <span className="font-medium">{s.name}</span>
                    <span className="text-xs text-muted">{s.subtitle}</span>
                  </span>
                  <span className="text-xs font-mono text-muted">{s.route}</span>
                </Command.Item>
              ))}
            </Command.Group>

            {/* 内置微工具 */}
            <Command.Group
              heading="工具铺微工具"
              className="[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-mono [&_[cmdk-group-heading]]:text-muted"
            >
              {BUILTIN_TOOLS.filter(
                (t) =>
                  !query.trim() ||
                  t.title.toLowerCase().includes(query.toLowerCase()) ||
                  t.summary.toLowerCase().includes(query.toLowerCase()),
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

            {/* 笔记 / 随笔 / 项目 */}
            {results && results.entries.length > 0 && (
              <Command.Group
                heading="笔记、随笔与项目"
                className="[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-mono [&_[cmdk-group-heading]]:text-muted"
              >
                {results.entries.map((entry) => (
                  <Command.Item
                    key={entry.slug}
                    onSelect={() => go(entry.route)}
                    className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl cursor-pointer text-ink data-[selected=true]:bg-life-soft"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <FileText className="w-4 h-4 opacity-75 shrink-0" />
                      <span className="truncate font-medium">{entry.title}</span>
                    </span>
                    <span className="text-xs font-mono text-muted shrink-0 uppercase">{entry.entry_type}</span>
                  </Command.Item>
                ))}
              </Command.Group>
            )}

            {/* 摄影胶卷 */}
            {results && results.rolls.length > 0 && (
              <Command.Group
                heading="暗房摄影胶卷"
                className="[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-mono [&_[cmdk-group-heading]]:text-muted"
              >
                {results.rolls.map((roll) => (
                  <Command.Item
                    key={roll.slug}
                    onSelect={() => go(roll.route)}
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

            {/* 精选外链资源 */}
            {results && results.resources.length > 0 && (
              <Command.Group
                heading="精选资源"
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

            {/* 站主登录后可见的私人储物间 */}
            {authenticated && results?.vault && results.vault.length > 0 && (
              <Command.Group
                heading="私人储物间（仅站主可见）"
                className="[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-mono [&_[cmdk-group-heading]]:text-explore"
              >
                {results.vault.map((v) => (
                  <Command.Item
                    key={v.id}
                    onSelect={() => go('/desk/vault')}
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
      </div>
    </div>
  );
}
