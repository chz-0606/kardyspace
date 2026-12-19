import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Eye, EyeOff, ImagePlus, Lock, Pin, Plus, RotateCcw, Save, Search, Trash2, X } from 'lucide-react';
import { api } from '@/lib/api';
import { ApiError } from '@/lib/api/client';
import { toLocalDateIso } from '@/lib/date';
import { SafeMarkdown } from '@/components/markdown/SafeMarkdown';
import type { StationId } from '@/config/site';
import type { EntryType, MaturityLevel, OwnerEntry } from '@/types/api';

interface DeskEntriesTabProps {
  entries: OwnerEntry[];
  initialFilter?: 'all' | 'library' | 'river' | 'studio' | 'vault';
  onChanged: (msg: string) => void;
  onError: (msg: string) => void;
}

const FILTER_OPTIONS = [
  { key: 'all', label: '全部' },
  { key: 'library', label: '笔记 / TIL' },
  { key: 'river', label: '随笔 / 信封' },
  { key: 'studio', label: '项目档案' },
  { key: 'vault', label: '私人储物间' },
] as const;

const RECOVERY_KEY = 'kardy_desk_recovery_draft_v1';

interface RecoverySnapshot {
  editingId?: number;
  title: string;
  summary: string;
  contentMd: string;
  savedAt: string;
}

/**
 * 书桌内容与私人储物间全量编辑器（v2.1 强化安全与防丢）
 * - 独立暂存稿保留：普通修改标签/置顶不会静默覆盖未载入的 draft_content_md
 * - 上传会话隔离：正文插图校验 editSessionRef，上传期间禁用切换与提交，并支持移除已删配图引用
 * - 时光信封时间精度保护：未修改解锁日期时完整保留原始 unlock_at 时间戳
 * - 编辑防丢与 409 冲突救援：sessionStorage 自动留存未保存正文、离开提示、冲突一键复制刷新
 */
export function DeskEntriesTab({ entries, initialFilter = 'all', onChanged, onError }: DeskEntriesTabProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const isVaultInit = initialFilter === 'vault';

  const [filter, setFilter] = useState<'all' | 'library' | 'river' | 'studio' | 'vault'>(initialFilter);
  const [query, setQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const editSessionRef = useRef(0);
  const [editingId, setEditingId] = useState<number | undefined>(undefined);
  const [expectedVersion, setExpectedVersion] = useState<number>(1);
  const [loadedDraftMd, setLoadedDraftMd] = useState<string | null>(null);
  const [draftAction, setDraftAction] = useState<'preserve' | 'clear'>('preserve');
  const [isCurrentlyPublished, setIsCurrentlyPublished] = useState(false);

  const [title, setTitle] = useState('');
  const [stationId, setStationId] = useState<StationId>('library');
  const [entryType, setEntryType] = useState<EntryType>(isVaultInit ? 'vault' : 'til');
  const [maturity, setMaturity] = useState<MaturityLevel>('seed');
  const [tagsText, setTagsText] = useState('');
  const [summary, setSummary] = useState('');
  const [contentMd, setContentMd] = useState('');
  const [visibility, setVisibility] = useState<'public' | 'private'>('private');
  const [publishStatus, setPublishStatus] = useState<'draft' | 'published'>('draft');
  const [unlockAt, setUnlockAt] = useState('');
  const [origUnlockAt, setOrigUnlockAt] = useState<string | null>(null);
  const [origUnlockDate, setOrigUnlockDate] = useState('');
  const [featuredInFilm, setFeaturedInFilm] = useState(false);
  const [isPinned, setIsPinned] = useState(false);
  const [mediaIds, setMediaIds] = useState<number[]>([]);
  const [uploadedUrlMap, setUploadedUrlMap] = useState<Record<number, string>>({});
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [conflictNotice, setConflictNotice] = useState(false);
  const [recovery, setRecovery] = useState<RecoverySnapshot | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      const raw = window.sessionStorage.getItem(RECOVERY_KEY);
      return raw ? (JSON.parse(raw) as RecoverySnapshot) : null;
    } catch {
      return null;
    }
  });

  const busy = saving || uploadingImg;

  const clearRecovery = () => {
    setRecovery(null);
    if (typeof window !== 'undefined') {
      try {
        window.sessionStorage.removeItem(RECOVERY_KEY);
      } catch {
        // 忽略存储异常
      }
    }
  };

  // 有未保存改动时：自动写入 sessionStorage 并在关闭页面前提醒
  useEffect(() => {
    if (!dirty || (!title.trim() && !contentMd.trim())) return;
    if (typeof window === 'undefined') return;
    const snap: RecoverySnapshot = {
      editingId,
      title,
      summary,
      contentMd,
      savedAt: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
    };
    try {
      window.sessionStorage.setItem(RECOVERY_KEY, JSON.stringify(snap));
    } catch {
      // 忽略存储上限
    }
    const onUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onUnload);
    return () => window.removeEventListener('beforeunload', onUnload);
  }, [dirty, editingId, title, summary, contentMd]);

  const resetForm = (presetVault = false) => {
    if (busy) return;
    editSessionRef.current += 1;
    setEditingId(undefined);
    setExpectedVersion(1);
    setLoadedDraftMd(null);
    setDraftAction('preserve');
    setIsCurrentlyPublished(false);
    setTitle('');
    setStationId(presetVault ? 'library' : filter === 'river' ? 'river' : filter === 'studio' ? 'studio' : 'library');
    setEntryType(
      presetVault ? 'vault' : filter === 'river' ? 'essay' : filter === 'studio' ? 'project' : 'til',
    );
    setMaturity('seed');
    setTagsText('');
    setSummary('');
    setContentMd('');
    setVisibility('private');
    setPublishStatus('draft');
    setUnlockAt('');
    setOrigUnlockAt(null);
    setOrigUnlockDate('');
    setFeaturedInFilm(false);
    setIsPinned(false);
    setMediaIds([]);
    setUploadedUrlMap({});
    setDirty(false);
    setConflictNotice(false);
  };

  const loadForEdit = (item: OwnerEntry) => {
    if (busy) return;
    editSessionRef.current += 1;
    const localUnlock = item.unlock_at ? toLocalDateIso(item.unlock_at) : '';
    setEditingId(item.id);
    setExpectedVersion(item.version);
    setLoadedDraftMd(item.draft_content_md ?? null);
    setDraftAction('preserve');
    setIsCurrentlyPublished(item.publish_status === 'published' && item.visibility === 'public');
    setTitle(item.title);
    setStationId(item.station_id);
    setEntryType(item.entry_type);
    setMaturity(item.maturity ?? 'seed');
    setTagsText(item.tags.join(', '));
    setSummary(item.summary);
    setContentMd(item.content_md);
    setVisibility(item.visibility);
    setPublishStatus(item.publish_status);
    setUnlockAt(localUnlock);
    setOrigUnlockAt(item.unlock_at ?? null);
    setOrigUnlockDate(localUnlock);
    setFeaturedInFilm(Boolean(item.featured_in_film));
    setIsPinned(Boolean(item.is_pinned));
    setMediaIds(item.media_ids ?? []);
    setUploadedUrlMap({});
    setDirty(false);
    setConflictNotice(false);
    setConfirmDeleteId(null);
  };

  // 切到 /desk/vault 时同步将空白表单锁死为储物间私有
  useEffect(() => {
    setFilter(initialFilter);
    if (initialFilter === 'vault' && !editingId) {
      setEntryType('vault');
      setVisibility('private');
      setPublishStatus('draft');
    }
  }, [initialFilter, editingId]);

  // 支持全局搜索带 ?id=123 直接打开对应条目编辑
  useEffect(() => {
    const rawId = searchParams.get('id');
    if (!rawId || entries.length === 0) return;
    const found = entries.find((e) => String(e.id) === rawId);
    if (found && found.id !== editingId) {
      loadForEdit(found);
      setSearchParams({}, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, entries]);

  const submitSave = async (stageDraftOnly: boolean) => {
    if (!title.trim() || busy) return;
    if (entryType === 'letter' && visibility === 'public' && publishStatus === 'published' && !unlockAt) {
      onError('公开时光信封请先选择解锁日期（若要立即拆封阅读，请选择今天或过去日期）');
      return;
    }

    const sessionToken = editSessionRef.current;
    setSaving(true);
    setConflictNotice(false);
    try {
      const tags = tagsText
        .split(/[,，\s]+/)
        .map((s) => s.trim())
        .filter(Boolean);

      // 自动清理本次新上传但已从正文（与暂存稿）中删掉的配图引用，防止旧图仍可公开访问
      const combinedText = `${contentMd}\n${loadedDraftMd ?? ''}`;
      const effectiveMediaIds = mediaIds.filter((id) => {
        const knownUrl = uploadedUrlMap[id];
        if (!knownUrl) return true;
        return combinedText.includes(knownUrl);
      });

      // 时光信封解锁日期未改动时原样保留原始时间戳，避免提前 8 小时解锁
      const effectiveUnlock =
        entryType !== 'letter'
          ? null
          : unlockAt && unlockAt === origUnlockDate && origUnlockAt
            ? origUnlockAt
            : unlockAt || null;

      // 普通保存时，只有明确载入或丢弃了暂存稿才清空 draft_content_md，否则保持已有暂存稿不变
      const draftField = stageDraftOnly
        ? contentMd
        : draftAction === 'clear'
          ? null
          : undefined;

      const saved = await api.saveOwnerEntry({
        id: editingId,
        title: title.trim(),
        station_id: stationId,
        entry_type: entryType,
        maturity,
        summary: summary.trim(),
        content_md: contentMd,
        draft_content_md: draftField,
        media_ids: effectiveMediaIds,
        visibility: entryType === 'vault' ? 'private' : visibility,
        publish_status: publishStatus,
        tags,
        unlock_at: effectiveUnlock,
        featured_in_film: featuredInFilm,
        is_pinned: isPinned,
        expected_version: editingId ? expectedVersion : undefined,
        stage_draft_only: stageDraftOnly,
      });

      if (editSessionRef.current === sessionToken) {
        setEditingId(saved.id);
        setExpectedVersion(saved.version);
        setLoadedDraftMd(saved.draft_content_md ?? null);
        setDraftAction('preserve');
        setIsCurrentlyPublished(saved.publish_status === 'published' && saved.visibility === 'public');
        setMediaIds(saved.media_ids ?? effectiveMediaIds);
        setOrigUnlockAt(saved.unlock_at ?? null);
        setOrigUnlockDate(saved.unlock_at ? toLocalDateIso(saved.unlock_at) : '');
        setDirty(false);
        clearRecovery();
      }
      onChanged(
        stageDraftOnly
          ? `已将修改安全暂存到草稿区（v${saved.version}），线上公开版本不受影响`
          : `已保存「${saved.title}」（v${saved.version} · ${saved.visibility === 'public' ? '公开' : '私密'}/${
              saved.publish_status === 'published' ? '已发布' : '草稿'
            }）`,
      );
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setConflictNotice(true);
      }
      onError(err instanceof Error ? err.message : '保存失败，请重试');
    } finally {
      setSaving(false);
    }
  };

  const handleInsertImage = async (file: File | null) => {
    if (!file || busy) return;
    const sessionToken = editSessionRef.current;
    setUploadingImg(true);
    try {
      const usage = entryType === 'vault' ? 'vault' : 'attachment';
      const vis = entryType === 'vault' ? 'private' : visibility;
      const uploaded = await api.uploadMedia(file, vis, usage);
      // 严守编辑会话隔离：若上传期间切换了条目，丢弃过期响应，绝不串写
      if (editSessionRef.current !== sessionToken) return;
      const imgUrl = vis === 'public' && uploaded.public_display_url ? uploaded.public_display_url : uploaded.display_url;
      setMediaIds((prev) => Array.from(new Set([...prev, uploaded.id])));
      setUploadedUrlMap((prev) => ({ ...prev, [uploaded.id]: imgUrl }));
      setContentMd((prev) => `${prev}${prev.endsWith('\n') || !prev ? '' : '\n\n'}![配图](${imgUrl})\n`);
      setDirty(true);
      onChanged('配图已上传并插入正文（保存后同步绑定公开引用）');
    } catch (err) {
      if (editSessionRef.current === sessionToken) {
        onError(err instanceof Error ? err.message : '插图上传失败');
      }
    } finally {
      setUploadingImg(false);
    }
  };

  const handleDelete = async (item: OwnerEntry) => {
    try {
      await api.deleteOwnerEntry(item.id);
      if (editingId === item.id) resetForm(filter === 'vault');
      setConfirmDeleteId(null);
      onChanged(`已删除「${item.title}」`);
    } catch (err) {
      onError(err instanceof Error ? err.message : '删除失败');
    }
  };

  const filtered = entries.filter((item) => {
    if (filter === 'vault' && item.entry_type !== 'vault') return false;
    if (filter === 'library' && (item.station_id !== 'library' || item.entry_type === 'vault')) return false;
    if (filter === 'river' && item.station_id !== 'river') return false;
    if (filter === 'studio' && item.station_id !== 'studio') return false;
    if (query.trim()) {
      const kw = query.trim().toLowerCase();
      return (
        item.title.toLowerCase().includes(kw) ||
        item.summary.toLowerCase().includes(kw) ||
        item.tags.some((t) => t.toLowerCase().includes(kw))
      );
    }
    return true;
  });

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* 左侧列表 */}
      <div className="lg:col-span-4 glass-card rounded-2xl p-4 space-y-3 flex flex-col max-h-[740px]">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-ink">内容列表（{filtered.length}）</h2>
          <button
            type="button"
            disabled={busy}
            onClick={() => resetForm(filter === 'vault')}
            className="min-h-[32px] px-2.5 py-1 rounded-lg bg-life-soft text-life text-xs font-semibold inline-flex items-center gap-1 cursor-pointer hover:opacity-90 disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" /> 新建条目
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5 text-[11px]">
          {FILTER_OPTIONS.map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => setFilter(opt.key)}
              className={`px-2.5 py-1 rounded-full border cursor-pointer transition-colors ${
                filter === opt.key
                  ? 'bg-ink text-canvas border-ink font-semibold'
                  : 'border-line bg-surface-solid text-muted hover:text-ink'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="筛选标题或标签..."
            className="w-full rounded-xl border border-line bg-surface-solid pl-8 pr-3 py-1.5 text-xs text-ink outline-none focus:border-life"
          />
        </div>

        <div className="space-y-2 overflow-y-auto pr-0.5 flex-1">
          {filtered.length === 0 && (
            <div className="py-10 text-center text-xs text-muted">当前分类暂无条目，点击上方「新建条目」开始。</div>
          )}
          {filtered.map((item) => (
            <div
              key={item.id}
              className={`rounded-xl border p-3 transition-colors space-y-1.5 ${
                editingId === item.id
                  ? 'border-life bg-life-soft/45'
                  : 'border-line bg-surface-solid/75 hover:border-life/50'
              }`}
            >
              <button
                type="button"
                disabled={busy}
                onClick={() => loadForEdit(item)}
                className="w-full text-left cursor-pointer space-y-1 disabled:opacity-60"
              >
                <div className="text-xs font-bold text-ink line-clamp-1 flex items-center gap-1">
                  {item.is_pinned && <Pin className="w-3 h-3 text-explore shrink-0" />}
                  <span className="truncate">{item.title}</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono text-muted">
                  <span className="px-1.5 py-0.5 rounded bg-surface-subtle text-ink">{item.entry_type}</span>
                  <span className={item.visibility === 'public' ? 'text-life' : 'text-explore'}>
                    {item.visibility === 'public' ? '公开' : '私密'}
                  </span>
                  <span>· {item.publish_status === 'published' ? '已发布' : '草稿'}</span>
                  {item.draft_content_md !== null && item.draft_content_md !== undefined && (
                    <span className="text-explore">· 有暂存稿</span>
                  )}
                  <span>· v{item.version}</span>
                </div>
              </button>

              <div className="flex items-center justify-end gap-1.5 pt-1 border-t border-line/50">
                {confirmDeleteId === item.id ? (
                  <>
                    <button
                      type="button"
                      onClick={() => handleDelete(item)}
                      className="px-2 py-0.5 rounded bg-explore text-white text-[11px] font-semibold cursor-pointer"
                    >
                      确认删除
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="px-2 py-0.5 rounded border border-line text-[11px] text-muted cursor-pointer"
                    >
                      取消
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(item.id)}
                    aria-label={`删除 ${item.title}`}
                    className="text-[11px] text-muted hover:text-explore inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" /> 删除
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 右侧编辑器 */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submitSave(false);
        }}
        className="lg:col-span-8 glass-card rounded-2xl p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-line">
          <div className="text-sm font-bold text-ink">
            {editingId ? `编辑记录 #${editingId}（版本 v${expectedVersion}）` : '新建内容（默认私密草稿，防误发）'}
            {dirty && <span className="ml-2 text-[11px] font-normal text-explore">· 未保存修改</span>}
          </div>
          {entryType === 'vault' && (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-explore bg-explore-soft px-2.5 py-0.5 rounded-full">
              <Lock className="w-3 h-3" /> 储物间硬锁私密，绝不对外暴露
            </span>
          )}
        </div>

        {/* 本地应急恢复草稿条（防会话过期或误关标签页丢稿） */}
        {recovery && !dirty && (
          <div className="rounded-xl bg-life-soft/60 border border-life/30 px-3.5 py-2 text-xs flex flex-wrap items-center justify-between gap-2">
            <span className="text-ink">
              发现上次未保存的本地草稿「{recovery.title || '无标题'}」（{recovery.savedAt}）
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setTitle(recovery.title);
                  setSummary(recovery.summary);
                  setContentMd(recovery.contentMd);
                  setDirty(true);
                  clearRecovery();
                }}
                className="px-2.5 py-1 rounded-lg bg-ink text-canvas font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" /> 恢复到编辑器
              </button>
              <button
                type="button"
                onClick={clearRecovery}
                className="text-muted hover:text-ink cursor-pointer"
              >
                忽略
              </button>
            </div>
          </div>
        )}

        {/* 409 版本冲突救援条 */}
        {conflictNotice && (
          <div className="rounded-xl bg-explore-soft border border-explore/35 px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
            <span className="text-explore font-medium">
              检测到其他标签页已更新该文章（409 冲突）。你可以先复制当前正文，再刷新最新版合并。
            </span>
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard?.writeText(contentMd);
                } catch {
                  // 忽略剪贴板权限错误
                }
                const latest = entries.find((e) => e.id === editingId);
                if (latest) loadForEdit(latest);
                setConflictNotice(false);
                onChanged('已复制你的当前正文到剪贴板，并重载为服务器最新版本');
              }}
              className="px-3 py-1 rounded-lg bg-explore text-white font-semibold cursor-pointer"
            >
              复制正文并重载最新版
            </button>
          </div>
        )}

        {/* 独立暂存稿提醒（明确区分保留、载入与丢弃） */}
        {loadedDraftMd !== null && (
          <div className="rounded-xl bg-amber-500/12 border border-amber-500/30 px-3.5 py-2 text-xs flex flex-wrap items-center justify-between gap-2">
            <span className="text-ink font-medium">
              这篇文章有一份尚未发布的暂存改稿（直接保存元数据不会覆盖它）。
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setContentMd(loadedDraftMd);
                  setLoadedDraftMd(null);
                  setDraftAction('clear');
                  setDirty(true);
                }}
                className="px-2.5 py-1 rounded-lg bg-ink text-canvas font-semibold cursor-pointer"
              >
                载入暂存稿继续写
              </button>
              <button
                type="button"
                onClick={() => {
                  setLoadedDraftMd(null);
                  setDraftAction('clear');
                  setDirty(true);
                }}
                className="px-2 py-1 rounded-lg border border-line text-muted hover:text-explore cursor-pointer"
              >
                丢弃暂存稿
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-muted">归属板块</span>
            <select
              value={stationId}
              onChange={(e) => {
                setStationId(e.target.value as StationId);
                setDirty(true);
              }}
              className="w-full rounded-xl border border-line bg-surface-solid px-3 py-2 text-ink"
            >
              <option value="library">学习笔记 (library)</option>
              <option value="river">日常随笔 (river)</option>
              <option value="studio">项目档案 (studio)</option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-muted">内容形态</span>
            <select
              value={entryType}
              onChange={(e) => {
                const next = e.target.value as EntryType;
                setEntryType(next);
                if (next === 'vault') setVisibility('private');
                if (next === 'essay' || next === 'letter') setStationId('river');
                if (next === 'project') setStationId('studio');
                if (next === 'note' || next === 'til') setStationId('library');
                setDirty(true);
              }}
              className="w-full rounded-xl border border-line bg-surface-solid px-3 py-2 text-ink"
            >
              <option value="til">TIL 今日小记</option>
              <option value="note">长笔记</option>
              <option value="essay">日常随笔</option>
              <option value="letter">时光信封（设解锁日）</option>
              <option value="project">项目作品</option>
              <option value="vault">私人储物间（硬锁私有）</option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-muted">公开 / 私密</span>
            <select
              value={entryType === 'vault' ? 'private' : visibility}
              disabled={entryType === 'vault'}
              onChange={(e) => {
                setVisibility(e.target.value as 'public' | 'private');
                setDirty(true);
              }}
              className="w-full rounded-xl border border-line bg-surface-solid px-3 py-2 text-ink disabled:opacity-60"
            >
              <option value="private">仅自己可见</option>
              <option value="public">公开展示</option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-muted">发布状态</span>
            <select
              value={publishStatus}
              onChange={(e) => {
                setPublishStatus(e.target.value as 'draft' | 'published');
                setDirty(true);
              }}
              className="w-full rounded-xl border border-line bg-surface-solid px-3 py-2 text-ink"
            >
              <option value="draft">草稿（未上线）</option>
              <option value="published">已发布</option>
            </select>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <label className="space-y-1 sm:col-span-2">
            <span className="text-muted">标签（逗号或空格分隔）</span>
            <input
              value={tagsText}
              onChange={(e) => {
                setTagsText(e.target.value);
                setDirty(true);
              }}
              placeholder="例如：生活, 笔记, 灵感"
              className="w-full rounded-xl border border-line bg-surface-solid px-3 py-2 text-ink outline-none focus:border-life"
            />
          </label>

          {entryType === 'letter' ? (
            <label className="space-y-1">
              <span className="text-explore font-medium">时光信封解锁日（东八区）</span>
              <input
                type="date"
                required={visibility === 'public' && publishStatus === 'published'}
                value={unlockAt}
                onChange={(e) => {
                  setUnlockAt(e.target.value);
                  setDirty(true);
                }}
                className="w-full rounded-xl border border-explore/40 bg-explore-soft/30 px-3 py-2 font-mono text-ink"
              />
            </label>
          ) : (
            <label className="space-y-1">
              <span className="text-muted">成熟度标记</span>
              <select
                value={maturity}
                onChange={(e) => {
                  setMaturity(e.target.value as MaturityLevel);
                  setDirty(true);
                }}
                className="w-full rounded-xl border border-line bg-surface-solid px-3 py-2 text-ink"
              >
                <option value="seed">🌱 刚记下</option>
                <option value="growing">🌿 整理中</option>
                <option value="evergreen">🌲 已验证</option>
              </select>
            </label>
          )}
        </div>

        <input
          required
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
            setDirty(true);
          }}
          placeholder="输入标题..."
          className="w-full rounded-xl border border-line bg-surface-solid px-3.5 py-2.5 text-base font-bold text-ink outline-none focus:border-life"
        />

        <div className="flex flex-wrap items-center gap-2">
          <input
            value={summary}
            onChange={(e) => {
              setSummary(e.target.value);
              setDirty(true);
            }}
            placeholder="一句话摘要（选填）"
            className="flex-1 min-w-[200px] rounded-xl border border-line bg-surface-solid px-3.5 py-2 text-xs text-ink outline-none focus:border-life"
          />
          <label className="min-h-[34px] px-3 py-1.5 rounded-xl border border-line bg-surface-solid hover:border-life text-xs font-medium text-ink inline-flex items-center gap-1.5 cursor-pointer">
            <ImagePlus className="w-3.5 h-3.5 text-life" />
            {uploadingImg ? '上传中...' : '插入配图'}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={busy}
              onChange={(e) => {
                void handleInsertImage(e.target.files?.[0] ?? null);
                e.target.value = '';
              }}
              className="hidden"
            />
          </label>
        </div>

        {/* 已关联附件引用管理：删图后可一键解除公开关联 */}
        {mediaIds.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
            <span>已关联配图引用：</span>
            {mediaIds.map((mid) => (
              <span
                key={mid}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-surface-subtle border border-line font-mono text-ink"
              >
                #{mid}
                <button
                  type="button"
                  title="解除该配图关联（保存后生效）"
                  onClick={() => {
                    setMediaIds((prev) => prev.filter((id) => id !== mid));
                    setDirty(true);
                  }}
                  className="text-muted hover:text-explore cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <textarea
            rows={11}
            value={contentMd}
            onChange={(e) => {
              setContentMd(e.target.value);
              setDirty(true);
            }}
            placeholder="使用 Markdown 写作，支持代码块、列表、引用..."
            className="w-full rounded-xl border border-line bg-surface-solid p-3.5 text-sm font-mono text-ink outline-none focus:border-life"
          />
          <div className="rounded-xl border border-line bg-surface-subtle/60 p-3.5 overflow-y-auto max-h-[275px]">
            <div className="text-[11px] font-mono text-muted mb-2">安全实时预览（DOMPurify）</div>
            <SafeMarkdown content={contentMd || '*在左侧输入 Markdown 即可实时预览*'} />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-4 text-xs text-ink">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={featuredInFilm}
                onChange={(e) => {
                  setFeaturedInFilm(e.target.checked);
                  setDirty(true);
                }}
                className="accent-life"
              />
              入选精选时间胶片
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={isPinned}
                onChange={(e) => {
                  setIsPinned(e.target.checked);
                  setDirty(true);
                }}
                className="accent-life"
              />
              置顶展示
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] text-muted inline-flex items-center gap-1">
              {visibility === 'public' && publishStatus === 'published' && entryType !== 'vault' ? (
                <>
                  <Eye className="w-3.5 h-3.5 text-life" /> 公开可见
                </>
              ) : (
                <>
                  <EyeOff className="w-3.5 h-3.5 text-explore" /> 仅后台可见
                </>
              )}
            </span>

            {editingId && isCurrentlyPublished && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void submitSave(true)}
                className="min-h-[40px] px-4 py-2 rounded-xl border border-life/40 bg-life-soft text-life text-xs font-semibold inline-flex items-center gap-1 cursor-pointer hover:opacity-90 disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" /> 暂存修改（不改线上）
              </button>
            )}

            <button
              type="submit"
              disabled={busy}
              className="min-h-[40px] px-5 py-2 rounded-xl bg-ink text-canvas text-xs font-semibold cursor-pointer hover:opacity-90 disabled:opacity-60"
            >
              {saving ? '保存中...' : uploadingImg ? '等待插图上传...' : editingId ? '保存并同步状态' : '保存条目'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
