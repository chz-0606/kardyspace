import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  BookOpen,
  Feather,
  FileText,
  Globe,
  ImagePlus,
  Lock,
  Mail,
  Pin,
  Plus,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '@/lib/api';
import { ApiError } from '@/lib/api/client';
import { toLocalDateIso } from '@/lib/date';
import {
  canonicalStationForType,
  getEntryPreset,
  getStationLabel,
  isEntryStationMismatched,
  parsePresetQuery,
  WRITING_PRESETS,
} from '@/lib/entryMeta';
import { SafeMarkdown } from '@/components/markdown/SafeMarkdown';
import type { StationId } from '@/config/site';
import type { EntryType, MaturityLevel, OwnerEntry } from '@/types/api';

interface DeskEntriesTabProps {
  entries: OwnerEntry[];
  initialFilter?: 'all' | 'library' | 'river' | 'studio' | 'vault';
  onChanged: (msg: string) => void;
  onError: (msg: string) => void;
}

type PublishMode = 'draft' | 'private' | 'public';

const RECOVERY_KEY = 'kardy_desk_recovery_draft_v1';

interface RecoverySnapshot {
  editingId?: number;
  title: string;
  summary: string;
  contentMd: string;
  savedAt: string;
}

function getPresetIcon(type: EntryType) {
  switch (type) {
    case 'til':
      return Sparkles;
    case 'note':
      return BookOpen;
    case 'essay':
      return Feather;
    case 'letter':
      return Mail;
    case 'vault':
      return Lock;
    default:
      return FileText;
  }
}

function resolvePublishMode(
  entryType: EntryType,
  visibility: 'public' | 'private',
  publishStatus: 'draft' | 'published',
): PublishMode {
  if (entryType === 'vault') {
    return publishStatus === 'published' ? 'private' : 'draft';
  }
  if (visibility === 'public' && publishStatus === 'published') return 'public';
  if (publishStatus === 'published') return 'private';
  return 'draft';
}

function splitPublishMode(
  mode: PublishMode,
  entryType: EntryType,
): { visibility: 'public' | 'private'; publishStatus: 'draft' | 'published' } {
  if (entryType === 'vault') {
    return { visibility: 'private', publishStatus: mode === 'private' ? 'published' : 'draft' };
  }
  if (mode === 'public') return { visibility: 'public', publishStatus: 'published' };
  if (mode === 'private') return { visibility: 'private', publishStatus: 'published' };
  return { visibility: 'private', publishStatus: 'draft' };
}

/**
 * 书桌内容与私人储物间全量编辑器（v2.2 方案 A 重构）
 * - 取消互相冲突的“归属板块”下拉框：顶部 5 个直观写作卡片单选即自动绑定唯一板块，彻底杜绝串台
 * - 合并“公开/私密 + 草稿/已发布”为直观三态发布胶囊（存为草稿 / 仅自己看 / 公开发布）
 * - 支持封面图上传与一键移除（随笔配图即自动成为首页可翻转明信片）
 * - 支持 ?new=til|note|essay|letter|vault 从前台页面直达对应类型写作
 * - 完整保留 409 冲突救援、独立暂存稿保护、上传会话隔离与 sessionStorage 防丢草稿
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
  const [legacyMismatchFrom, setLegacyMismatchFrom] = useState<StationId | null>(null);

  const [title, setTitle] = useState('');
  const [entryType, setEntryType] = useState<EntryType>(isVaultInit ? 'vault' : 'til');
  const [publishMode, setPublishMode] = useState<PublishMode>('draft');
  const [maturity, setMaturity] = useState<MaturityLevel>('seed');
  const [tagsText, setTagsText] = useState('');
  const [summary, setSummary] = useState('');
  const [contentMd, setContentMd] = useState('');
  const [coverMediaId, setCoverMediaId] = useState<number | null>(null);
  const [coverPreviewUrl, setCoverPreviewUrl] = useState<string | null>(null);
  const [coverTouched, setCoverTouched] = useState(false);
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
  const [uploadingCover, setUploadingCover] = useState(false);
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

  const busy = saving || uploadingImg || uploadingCover;
  const activePreset = getEntryPreset(entryType);
  const stationId = canonicalStationForType(entryType);
  const { visibility, publishStatus } = splitPublishMode(publishMode, entryType);

  const hasLegacyStudio = useMemo(() => entries.some((e) => e.station_id === 'studio'), [entries]);

  const filterOptions = useMemo(() => {
    const base: Array<{ key: 'all' | 'library' | 'river' | 'studio' | 'vault'; label: string }> = [
      { key: 'all', label: '全部' },
      { key: 'library', label: '笔记' },
      { key: 'river', label: '随笔 / 信封' },
      { key: 'vault', label: '私人储物间' },
    ];
    if (hasLegacyStudio || filter === 'studio') {
      base.splice(3, 0, { key: 'studio', label: '项目归档' });
    }
    return base;
  }, [hasLegacyStudio, filter]);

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

  const resetForm = (presetType?: EntryType) => {
    if (busy) return;
    editSessionRef.current += 1;
    const nextType: EntryType =
      presetType ?? (filter === 'vault' ? 'vault' : filter === 'river' ? 'essay' : 'til');
    setEditingId(undefined);
    setExpectedVersion(1);
    setLoadedDraftMd(null);
    setDraftAction('preserve');
    setIsCurrentlyPublished(false);
    setLegacyMismatchFrom(null);
    setTitle('');
    setEntryType(nextType);
    setPublishMode('draft');
    setMaturity('seed');
    setTagsText('');
    setSummary('');
    setContentMd('');
    setCoverMediaId(null);
    setCoverPreviewUrl(null);
    setCoverTouched(false);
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
    setLegacyMismatchFrom(isEntryStationMismatched(item) ? item.station_id : null);
    setTitle(item.title);
    setEntryType(item.entry_type);
    setPublishMode(resolvePublishMode(item.entry_type, item.visibility, item.publish_status));
    setMaturity(item.maturity ?? 'seed');
    setTagsText(item.tags.join(', '));
    setSummary(item.summary);
    setContentMd(item.content_md);
    setCoverMediaId(item.cover_media_id ?? null);
    setCoverPreviewUrl(item.cover_url ?? null);
    setCoverTouched(false);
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
      setPublishMode('draft');
    }
  }, [initialFilter, editingId]);

  // 支持从前台各板块通过 ?new=til|note|essay|letter|vault 或全局搜索 ?id=123 直达
  useEffect(() => {
    const rawNew = searchParams.get('new');
    const presetNew = parsePresetQuery(rawNew);
    if (presetNew) {
      resetForm(presetNew);
      if (presetNew === 'vault') setFilter('vault');
      else if (presetNew === 'essay' || presetNew === 'letter') setFilter('river');
      else setFilter('library');
      setSearchParams({}, { replace: true });
      return;
    }

    const rawId = searchParams.get('id');
    if (!rawId || entries.length === 0) return;
    const found = entries.find((e) => String(e.id) === rawId);
    if (found && found.id !== editingId) {
      loadForEdit(found);
      setSearchParams({}, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, entries]);

  const handleSelectType = (nextType: EntryType) => {
    setEntryType(nextType);
    if (nextType === 'vault' && publishMode === 'public') {
      setPublishMode('private');
    }
    setDirty(true);
  };

  const submitSave = async (stageDraftOnly: boolean) => {
    if (!title.trim() || busy) return;
    if (entryType === 'letter' && visibility === 'public' && publishStatus === 'published' && !unlockAt) {
      onError('公开发布时光信封请先选择解锁日期（若要立即拆封阅读，请选择今天或过去日期）');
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

      const effectiveCoverId = coverTouched ? coverMediaId : undefined;

      const saved = await api.saveOwnerEntry({
        id: editingId,
        title: title.trim(),
        station_id: stationId,
        entry_type: entryType,
        maturity,
        summary: summary.trim(),
        content_md: contentMd,
        draft_content_md: draftField,
        cover_media_id: effectiveCoverId,
        media_ids: effectiveMediaIds,
        visibility,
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
        setLegacyMismatchFrom(null);
        if (!stageDraftOnly) {
          setCoverMediaId(saved.cover_media_id ?? null);
          setCoverPreviewUrl(saved.cover_url ?? (effectiveCoverId ? coverPreviewUrl : null));
          setCoverTouched(false);
        }
        setMediaIds(saved.media_ids ?? effectiveMediaIds);
        setOrigUnlockAt(saved.unlock_at ?? null);
        setOrigUnlockDate(saved.unlock_at ? toLocalDateIso(saved.unlock_at) : '');
        setDirty(stageDraftOnly && coverTouched);
        clearRecovery();
      }

      const preset = getEntryPreset(saved.entry_type);
      const stateLabel =
        saved.visibility === 'public' && saved.publish_status === 'published'
          ? `已公开发布到「${preset.listBadge}」`
          : saved.publish_status === 'published'
            ? '已保存为「仅自己可见」'
            : '已存为草稿';

      onChanged(
        stageDraftOnly
          ? `已将修改安全暂存到草稿区（v${saved.version}），线上公开版本不受影响`
          : `「${saved.title}」${stateLabel}（v${saved.version}）`,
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
      // 严格按条目当前可见性上传：私密草稿正文配图保持 private，杜绝删图转公开后意外泄露
      const vis = entryType === 'vault' ? 'private' : visibility;
      const uploaded = await api.uploadMedia(file, vis, usage);
      if (editSessionRef.current !== sessionToken) return;
      const imgUrl = vis === 'public' && uploaded.public_display_url ? uploaded.public_display_url : uploaded.display_url;
      setMediaIds((prev) => Array.from(new Set([...prev, uploaded.id])));
      setUploadedUrlMap((prev) => ({ ...prev, [uploaded.id]: imgUrl }));
      setContentMd((prev) => `${prev}${prev.endsWith('\n') || !prev ? '' : '\n\n'}![配图](${imgUrl})\n`);
      setDirty(true);
      onChanged('配图已上传并插入正文（保存条目后生效）');
    } catch (err) {
      if (editSessionRef.current === sessionToken) {
        onError(err instanceof Error ? err.message : '插图上传失败');
      }
    } finally {
      setUploadingImg(false);
    }
  };

  const handleUploadCover = async (file: File | null) => {
    if (!file || busy || entryType === 'vault') return;
    const sessionToken = editSessionRef.current;
    setUploadingCover(true);
    try {
      // 后端 may_serve 校验文章必须为公开+已发布+已解锁才会放行封面直链，因此草稿先上传也安全
      const uploaded = await api.uploadMedia(file, 'public', 'attachment');
      if (editSessionRef.current !== sessionToken) return;
      setCoverMediaId(uploaded.id);
      setCoverPreviewUrl(uploaded.thumb_url || uploaded.display_url);
      setCoverTouched(true);
      setDirty(true);
      onChanged('封面图已上传，点击底部保存后即可在文章和明信片中显示');
    } catch (err) {
      if (editSessionRef.current === sessionToken) {
        onError(err instanceof Error ? err.message : '封面图上传失败');
      }
    } finally {
      setUploadingCover(false);
    }
  };

  const handleDelete = async (item: OwnerEntry) => {
    try {
      await api.deleteOwnerEntry(item.id);
      if (editingId === item.id) resetForm(filter === 'vault' ? 'vault' : filter === 'river' ? 'essay' : 'til');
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

  // 底部提交按钮明确写出动作和去向，所见即所得
  const primaryActionLabel = (() => {
    if (saving) return '保存中...';
    if (uploadingImg || uploadingCover) return '等待图片上传...';
    if (publishMode === 'public' && entryType !== 'vault') {
      return entryType === 'letter'
        ? `封存并发布到「${activePreset.listBadge}」`
        : `公开发布到「${activePreset.listBadge}」`;
    }
    if (publishMode === 'private') {
      return entryType === 'vault' ? '存入私人储物间' : '保存（仅自己可见）';
    }
    return editingId ? '保存草稿更新' : '存为草稿';
  })();

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* 左侧列表 */}
      <div className="lg:col-span-4 glass-card rounded-2xl p-4 space-y-3 flex flex-col max-h-[780px]">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-ink">内容列表（{filtered.length}）</h2>
          <button
            type="button"
            disabled={busy}
            onClick={() => resetForm()}
            className="min-h-[32px] px-2.5 py-1 rounded-lg bg-life-soft text-life text-xs font-semibold inline-flex items-center gap-1 cursor-pointer hover:opacity-90 disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" /> 写新内容
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5 text-[11px]">
          {filterOptions.map((opt) => (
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
            <div className="py-10 text-center text-xs text-muted">当前分类暂无条目，点击上方「写新内容」开始。</div>
          )}
          {filtered.map((item) => {
            const preset = getEntryPreset(item.entry_type);
            const mismatched = isEntryStationMismatched(item);
            const itemMode = resolvePublishMode(item.entry_type, item.visibility, item.publish_status);
            return (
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
                  className="w-full text-left cursor-pointer space-y-1.5 disabled:opacity-60"
                >
                  <div className="text-xs font-bold text-ink line-clamp-1 flex items-center gap-1">
                    {item.is_pinned && <Pin className="w-3 h-3 text-explore shrink-0" />}
                    <span className="truncate">{item.title}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                    <span
                      className={`px-1.5 py-0.5 rounded font-medium ${
                        preset.tone === 'explore'
                          ? 'bg-explore-soft text-explore'
                          : preset.tone === 'life'
                            ? 'bg-life-soft text-life'
                            : 'bg-surface-subtle text-muted'
                      }`}
                    >
                      {preset.listBadge}
                    </span>
                    <span
                      className={
                        itemMode === 'public'
                          ? 'text-life font-medium'
                          : itemMode === 'private'
                            ? 'text-muted'
                            : 'text-explore'
                      }
                    >
                      {itemMode === 'public' ? '公开已发' : itemMode === 'private' ? '仅自己看' : '草稿'}
                    </span>
                    {mismatched && (
                      <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 font-medium inline-flex items-center gap-0.5">
                        <AlertTriangle className="w-2.5 h-2.5" /> 现位于{getStationLabel(item.station_id)}·点开理顺
                      </span>
                    )}
                    {item.draft_content_md !== null && item.draft_content_md !== undefined && (
                      <span className="text-explore">· 有暂存稿</span>
                    )}
                  </div>
                </button>

                <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-line/50 text-[10px] text-muted">
                  <span className="font-mono">{toLocalDateIso(item.occurred_at)} · v{item.version}</span>
                  {confirmDeleteId === item.id ? (
                    <div className="flex items-center gap-1.5">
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
                    </div>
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
            );
          })}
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
            {editingId ? `编辑条目 #${editingId}（v${expectedVersion}）` : '写一篇新内容'}
            {dirty && <span className="ml-2 text-[11px] font-normal text-explore">· 未保存修改</span>}
          </div>
          {entryType === 'vault' && (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-explore bg-explore-soft px-2.5 py-0.5 rounded-full">
              <Lock className="w-3 h-3" /> 储物间硬锁私密，绝不对外暴露
            </span>
          )}
        </div>

        {/* 旧数据归属错位提醒（点保存自动理顺到当前所选类型的唯一板块） */}
        {legacyMismatchFrom && (
          <div className="rounded-xl bg-amber-500/12 border border-amber-500/35 px-3.5 py-2.5 text-xs text-ink flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <div className="font-semibold">
                检测到旧记录归属错位：它目前落在「{getStationLabel(legacyMismatchFrom)}」板块，但形态是「{activePreset.label}」。
              </div>
              <div className="text-muted">
                请直接在下方 5 个卡片里选你真正想放的分类（比如点「日常随笔」留在随笔，或保留「随手小记」归回笔记），然后点底部保存按钮即可一键理顺。
              </div>
            </div>
          </div>
        )}

        {/* 本地应急恢复草稿条 */}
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

        {/* 独立暂存稿提醒 */}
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

        {/* 第一步：单选写作类型（自动决定唯一前台板块，彻底消灭双下拉框冲突） */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-ink">1. 选择写作类型（自动归入对应板块）</span>
            <span className="text-[11px] text-muted">
              去向：<strong className="text-life font-semibold">{activePreset.destination}</strong>
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-2">
            {WRITING_PRESETS.map((preset) => {
              const Icon = getPresetIcon(preset.type);
              const selected = entryType === preset.type;
              return (
                <button
                  key={preset.type}
                  type="button"
                  onClick={() => handleSelectType(preset.type)}
                  className={`rounded-xl border px-3 py-2.5 text-left transition-all cursor-pointer space-y-0.5 ${
                    selected
                      ? preset.tone === 'explore'
                        ? 'border-explore bg-explore-soft/75 shadow-xs'
                        : preset.tone === 'life'
                          ? 'border-life bg-life-soft/75 shadow-xs'
                          : 'border-ink bg-surface-subtle shadow-xs'
                      : 'border-line bg-surface-solid/75 hover:border-life/50'
                  }`}
                >
                  <div
                    className={`inline-flex items-center gap-1.5 text-xs font-bold ${
                      selected
                        ? preset.tone === 'explore'
                          ? 'text-explore'
                          : preset.tone === 'life'
                            ? 'text-life'
                            : 'text-ink'
                        : 'text-ink'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{preset.label}</span>
                  </div>
                  <div className="text-[10px] text-muted truncate">{preset.listBadge}</div>
                </button>
              );
            })}
          </div>

          <p className="text-[11px] text-muted px-0.5">{activePreset.hint}</p>

          {entryType === 'project' && (
            <div className="rounded-lg border border-line bg-surface-subtle/70 px-3 py-1.5 text-[11px] text-muted">
              当前编辑的是旧版「项目档案」条目，可直接保存修改，或点击上方任意常用卡片转换归属。
            </div>
          )}
        </div>

        {/* 第二步：三态发布胶囊 + 标签/条件字段 */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 text-xs items-end">
          <div className="sm:col-span-6 space-y-1.5">
            <span className="font-semibold text-ink block">2. 发布可见性</span>
            <div className="grid grid-cols-3 gap-1 rounded-xl border border-line bg-surface-subtle p-1">
              {(
                [
                  { key: 'draft', label: '存为草稿', icon: FileText },
                  { key: 'private', label: '仅自己看', icon: Lock },
                  { key: 'public', label: '公开发布', icon: Globe },
                ] as const
              ).map(({ key, label, icon: Icon }) => {
                const disabled = entryType === 'vault' && key === 'public';
                const active = publishMode === key;
                return (
                  <button
                    key={key}
                    type="button"
                    disabled={disabled}
                    title={disabled ? '私人储物间硬锁私密，无法公开' : undefined}
                    onClick={() => {
                      setPublishMode(key);
                      setDirty(true);
                    }}
                    className={`min-h-[32px] px-2 py-1 rounded-lg font-semibold inline-flex items-center justify-center gap-1 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                      active
                        ? key === 'public'
                          ? 'bg-life text-white shadow-xs'
                          : 'bg-surface-solid text-ink shadow-xs'
                        : 'text-muted hover:text-ink'
                    }`}
                  >
                    <Icon className="w-3 h-3 shrink-0" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <label className="sm:col-span-6 space-y-1.5">
            <span className="text-muted block">标签（逗号或空格分隔）</span>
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
        </div>

        {/* 按类型按需展示：时光信封解锁日 / 笔记成熟度 / 封面图（随笔明信片图） */}
        {(entryType === 'letter' || activePreset.supportsMaturity || activePreset.supportsCover) && (
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 text-xs items-center">
            {entryType === 'letter' && (
              <label className="sm:col-span-5 space-y-1">
                <span className="text-explore font-semibold block">时光信封解锁日（东八区）</span>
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
            )}

            {activePreset.supportsMaturity && (
              <label className="sm:col-span-4 space-y-1">
                <span className="text-muted block">成熟度标记（选填）</span>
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

            {activePreset.supportsCover && (
              <div
                className={`${
                  entryType === 'letter'
                    ? 'sm:col-span-7'
                    : activePreset.supportsMaturity
                      ? 'sm:col-span-8'
                      : 'sm:col-span-12'
                } space-y-1`}
              >
                <span className="text-muted block">
                  {entryType === 'essay'
                    ? '封面图（选填，上传后自动在首页变成可翻转生活明信片）'
                    : '文章封面图（选填）'}
                </span>
                <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-line bg-surface-subtle/60 px-3 py-1.5 min-h-[38px]">
                  {coverPreviewUrl ? (
                    <>
                      <img
                        src={coverPreviewUrl}
                        alt="封面预览"
                        className="w-12 h-8 rounded-md object-cover border border-line shrink-0"
                      />
                      <span className="text-[11px] text-ink font-medium">已设封面图</span>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setCoverMediaId(null);
                          setCoverPreviewUrl(null);
                          setCoverTouched(true);
                          setDirty(true);
                        }}
                        className="ml-auto text-[11px] text-muted hover:text-explore inline-flex items-center gap-0.5 cursor-pointer"
                      >
                        <X className="w-3 h-3" /> 移除
                      </button>
                    </>
                  ) : (
                    <span className="text-[11px] text-muted">未设封面（纯文字卡片展示）</span>
                  )}
                  <label className="ml-auto px-2.5 py-1 rounded-lg border border-line bg-surface-solid hover:border-life text-[11px] font-medium text-ink inline-flex items-center gap-1 cursor-pointer">
                    <ImagePlus className="w-3 h-3 text-life" />
                    {uploadingCover ? '上传中...' : coverPreviewUrl ? '更换封面' : '上传封面'}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      disabled={busy}
                      onChange={(e) => {
                        void handleUploadCover(e.target.files?.[0] ?? null);
                        e.target.value = '';
                      }}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
            )}
          </div>
        )}

        <input
          required
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
            setDirty(true);
          }}
          placeholder={
            entryType === 'til'
              ? '写一句小记标题，例如：杭州初雪 / 今天学到的一个小技巧...'
              : entryType === 'essay'
                ? '给这篇随笔起个标题...'
                : entryType === 'letter'
                  ? '给未来这封信写个标题...'
                  : '输入标题...'
          }
          className="w-full rounded-xl border border-line bg-surface-solid px-3.5 py-2.5 text-base font-bold text-ink outline-none focus:border-life"
        />

        <div className="flex flex-wrap items-center gap-2">
          <input
            value={summary}
            onChange={(e) => {
              setSummary(e.target.value);
              setDirty(true);
            }}
            placeholder="一句话摘要（选填，会显示在卡片列表里）"
            className="flex-1 min-w-[200px] rounded-xl border border-line bg-surface-solid px-3.5 py-2 text-xs text-ink outline-none focus:border-life"
          />
          <label className="min-h-[34px] px-3 py-1.5 rounded-xl border border-line bg-surface-solid hover:border-life text-xs font-medium text-ink inline-flex items-center gap-1.5 cursor-pointer">
            <ImagePlus className="w-3.5 h-3.5 text-life" />
            {uploadingImg ? '上传中...' : '正文插图'}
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

        {/* 已关联附件引用管理 */}
        {mediaIds.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
            <span>已关联正文配图：</span>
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
            placeholder="使用 Markdown 写作，支持标题、代码块、列表、引用..."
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
              className={`min-h-[40px] px-5 py-2 rounded-xl text-xs font-semibold cursor-pointer hover:opacity-90 disabled:opacity-60 transition-opacity ${
                publishMode === 'public' && entryType !== 'vault'
                  ? 'bg-gradient-to-r from-life to-sky-600 dark:from-teal-500/90 dark:to-cyan-600/90 text-white shadow-sm'
                  : 'bg-ink text-canvas'
              }`}
            >
              {primaryActionLabel}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
