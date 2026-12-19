import { useEffect, useState } from 'react';
import { Eye, EyeOff, Lock, Plus, Search, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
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
  { key: 'studio', label: '项目实验' },
  { key: 'vault', label: '私人储物间' },
] as const;

export function DeskEntriesTab({ entries, initialFilter = 'all', onChanged, onError }: DeskEntriesTabProps) {
  const [filter, setFilter] = useState<'all' | 'library' | 'river' | 'studio' | 'vault'>(initialFilter);
  const [query, setQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  // 编辑器状态
  const [editingId, setEditingId] = useState<number | undefined>(undefined);
  const [expectedVersion, setExpectedVersion] = useState<number>(1);
  const [title, setTitle] = useState('');
  const [stationId, setStationId] = useState<StationId>('library');
  const [entryType, setEntryType] = useState<EntryType>('til');
  const [maturity, setMaturity] = useState<MaturityLevel>('seed');
  const [tagsText, setTagsText] = useState('');
  const [summary, setSummary] = useState('');
  const [contentMd, setContentMd] = useState('');
  const [visibility, setVisibility] = useState<'public' | 'private'>('public');
  const [publishStatus, setPublishStatus] = useState<'draft' | 'published'>('published');
  const [unlockAt, setUnlockAt] = useState('');
  const [featuredInFilm, setFeaturedInFilm] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setFilter(initialFilter);
  }, [initialFilter]);

  const resetForm = (presetVault = false) => {
    setEditingId(undefined);
    setExpectedVersion(1);
    setTitle('');
    setStationId(presetVault ? 'library' : filter === 'river' ? 'river' : filter === 'studio' ? 'studio' : 'library');
    setEntryType(
      presetVault ? 'vault' : filter === 'river' ? 'essay' : filter === 'studio' ? 'project' : 'til',
    );
    setMaturity('seed');
    setTagsText('');
    setSummary('');
    setContentMd('');
    setVisibility(presetVault ? 'private' : 'public');
    setPublishStatus(presetVault ? 'draft' : 'published');
    setUnlockAt('');
    setFeaturedInFilm(false);
  };

  const loadForEdit = (item: OwnerEntry) => {
    setEditingId(item.id);
    setExpectedVersion(item.version);
    setTitle(item.title);
    setStationId(item.station_id);
    setEntryType(item.entry_type);
    setMaturity(item.maturity ?? 'seed');
    setTagsText(item.tags.join(', '));
    setSummary(item.summary);
    setContentMd(item.content_md);
    setVisibility(item.visibility);
    setPublishStatus(item.publish_status);
    setUnlockAt(item.unlock_at ? item.unlock_at.slice(0, 10) : '');
    setFeaturedInFilm(item.featured_in_film);
    setConfirmDeleteId(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      const tags = tagsText
        .split(/[,，\s]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const saved = await api.saveOwnerEntry({
        id: editingId,
        title: title.trim(),
        station_id: stationId,
        entry_type: entryType,
        maturity,
        summary: summary.trim(),
        content_md: contentMd,
        visibility: entryType === 'vault' ? 'private' : visibility,
        publish_status: publishStatus,
        tags,
        unlock_at: entryType === 'letter' ? unlockAt || null : null,
        featured_in_film: featuredInFilm,
        expected_version: editingId ? expectedVersion : undefined,
      });
      setEditingId(saved.id);
      setExpectedVersion(saved.version);
      onChanged(
        `已保存「${saved.title}」（v${saved.version} · ${saved.visibility === 'public' ? '公开' : '私密'}/${
          saved.publish_status === 'published' ? '已发布' : '草稿'
        }）`,
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : '保存失败，请重试');
    } finally {
      setSaving(false);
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
      <div className="lg:col-span-4 glass-card rounded-2xl p-4 space-y-3 flex flex-col max-h-[700px]">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-ink">内容列表（{filtered.length}）</h2>
          <button
            type="button"
            onClick={() => resetForm(filter === 'vault')}
            className="min-h-[32px] px-2.5 py-1 rounded-lg bg-life-soft text-life text-xs font-semibold inline-flex items-center gap-1 cursor-pointer hover:opacity-90"
          >
            <Plus className="w-3.5 h-3.5" /> 新建条目
          </button>
        </div>

        {/* 分类筛选 */}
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

        {/* 搜索框 */}
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="筛选标题或标签..."
            className="w-full rounded-xl border border-line bg-surface-solid pl-8 pr-3 py-1.5 text-xs text-ink outline-none focus:border-life"
          />
        </div>

        {/* 条目卡片流 */}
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
                onClick={() => loadForEdit(item)}
                className="w-full text-left cursor-pointer space-y-1"
              >
                <div className="text-xs font-bold text-ink line-clamp-1">{item.title}</div>
                <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono text-muted">
                  <span className="px-1.5 py-0.5 rounded bg-surface-subtle text-ink">{item.entry_type}</span>
                  <span className={item.visibility === 'public' ? 'text-life' : 'text-explore'}>
                    {item.visibility === 'public' ? '公开' : '私密'}
                  </span>
                  <span>· {item.publish_status === 'published' ? '已发布' : '草稿'}</span>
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

      {/* 右侧全量编辑器 */}
      <form onSubmit={handleSave} className="lg:col-span-8 glass-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-line">
          <div className="text-sm font-bold text-ink">
            {editingId ? `编辑记录 #${editingId}（当前版本 v${expectedVersion}）` : '新建内容 / 笔记 / 随笔 / 私人备忘'}
          </div>
          {entryType === 'vault' && (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-explore bg-explore-soft px-2.5 py-0.5 rounded-full">
              <Lock className="w-3 h-3" /> 储物间强制私密，绝不对外暴露
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-muted">归属板块</span>
            <select
              value={stationId}
              onChange={(e) => setStationId(e.target.value as StationId)}
              className="w-full rounded-xl border border-line bg-surface-solid px-3 py-2 text-ink"
            >
              <option value="library">学习笔记 (library)</option>
              <option value="river">日常随笔 (river)</option>
              <option value="studio">项目实验 (studio)</option>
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
              }}
              className="w-full rounded-xl border border-line bg-surface-solid px-3 py-2 text-ink"
            >
              <option value="til">TIL 今日小记</option>
              <option value="note">技术长笔记</option>
              <option value="essay">日常随笔</option>
              <option value="letter">时光信封（可设解锁日）</option>
              <option value="project">项目作品</option>
              <option value="vault">私人储物间（硬锁私有）</option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-muted">公开 / 私密</span>
            <select
              value={entryType === 'vault' ? 'private' : visibility}
              disabled={entryType === 'vault'}
              onChange={(e) => setVisibility(e.target.value as 'public' | 'private')}
              className="w-full rounded-xl border border-line bg-surface-solid px-3 py-2 text-ink disabled:opacity-60"
            >
              <option value="public">公开展示</option>
              <option value="private">仅自己可见</option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-muted">发布状态</span>
            <select
              value={publishStatus}
              onChange={(e) => setPublishStatus(e.target.value as 'draft' | 'published')}
              className="w-full rounded-xl border border-line bg-surface-solid px-3 py-2 text-ink"
            >
              <option value="published">已发布</option>
              <option value="draft">存为草稿</option>
            </select>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <label className="space-y-1 sm:col-span-2">
            <span className="text-muted">标签（用逗号或空格分隔）</span>
            <input
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              placeholder="例如：React, 排错, 校园日常"
              className="w-full rounded-xl border border-line bg-surface-solid px-3 py-2 text-ink outline-none focus:border-life"
            />
          </label>

          {entryType === 'letter' ? (
            <label className="space-y-1">
              <span className="text-explore font-medium">时光信封解锁日期</span>
              <input
                type="date"
                value={unlockAt}
                onChange={(e) => setUnlockAt(e.target.value)}
                className="w-full rounded-xl border border-explore/40 bg-explore-soft/30 px-3 py-2 font-mono text-ink"
              />
            </label>
          ) : (
            <label className="space-y-1">
              <span className="text-muted">成熟度标记</span>
              <select
                value={maturity}
                onChange={(e) => setMaturity(e.target.value as MaturityLevel)}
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
          onChange={(e) => setTitle(e.target.value)}
          placeholder="输入标题..."
          className="w-full rounded-xl border border-line bg-surface-solid px-3.5 py-2.5 text-base font-bold text-ink outline-none focus:border-life"
        />

        <input
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
          placeholder="一句话摘要（列表卡片展示用，选填）"
          className="w-full rounded-xl border border-line bg-surface-solid px-3.5 py-2 text-xs text-ink outline-none focus:border-life"
        />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <textarea
            rows={11}
            value={contentMd}
            onChange={(e) => setContentMd(e.target.value)}
            placeholder="使用 Markdown 写作，支持代码块、列表、引用..."
            className="w-full rounded-xl border border-line bg-surface-solid p-3.5 text-sm font-mono text-ink outline-none focus:border-life"
          />
          <div className="rounded-xl border border-line bg-surface-subtle/60 p-3.5 overflow-y-auto max-h-[275px]">
            <div className="text-[11px] font-mono text-muted mb-2">实时安全预览（DOMPurify）</div>
            <SafeMarkdown content={contentMd || '*在左侧输入 Markdown 即可实时预览*'} />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <label className="inline-flex items-center gap-2 text-xs text-ink cursor-pointer">
            <input
              type="checkbox"
              checked={featuredInFilm}
              onChange={(e) => setFeaturedInFilm(e.target.checked)}
              className="accent-life"
            />
            入选时间轴「精选时间胶片」
          </label>

          <div className="flex items-center gap-2">
            <span className="text-[11px] text-muted inline-flex items-center gap-1">
              {visibility === 'public' && publishStatus === 'published' && entryType !== 'vault' ? (
                <>
                  <Eye className="w-3.5 h-3.5 text-life" /> 保存后全站立即展示
                </>
              ) : (
                <>
                  <EyeOff className="w-3.5 h-3.5 text-explore" /> 仅后台可见
                </>
              )}
            </span>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[40px] px-5 py-2 rounded-xl bg-ink text-canvas text-xs font-semibold cursor-pointer hover:opacity-90 disabled:opacity-60"
            >
              {saving ? '保存中...' : editingId ? '保存修改' : '发布 / 保存条目'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
