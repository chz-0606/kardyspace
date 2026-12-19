import { useEffect, useState } from 'react';
import { Eye, Lock, Plus, Repeat, SlidersHorizontal } from 'lucide-react';
import { api } from '@/lib/api';
import { useToast } from '@/components/common/ToastProvider';
import {
  CALENDAR_COLORS,
  CALENDAR_KINDS,
  CALENDAR_STICKERS,
  CalendarSticker,
} from './calendarMeta';
import type {
  CalendarColorKey,
  CalendarIconKey,
  CalendarKind,
  OwnerCalendarItem,
} from '@/types/api';

interface CalendarQuickEditorProps {
  selectedDate: string;
  editingItem?: OwnerCalendarItem | null;
  onCancelEdit?: () => void;
  onSaved: (item: OwnerCalendarItem) => void;
}

/**
 * 日历极速标注 & 详情编辑器（公开页日期面板与 /desk/calendar 共用）
 * - 默认 1 行输入回车即保存（极简零负担）
 * - 展开可配置色标、贴纸、DDL 截止日、每年重复纪念日、以及严格隔离的公开投影预览
 */
export function CalendarQuickEditor({
  selectedDate,
  editingItem,
  onCancelEdit,
  onSaved,
}: CalendarQuickEditorProps) {
  const { toast } = useToast();
  const [expanded, setExpanded] = useState(Boolean(editingItem));
  const [saving, setSaving] = useState(false);

  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<CalendarKind>('event');
  const [planDate, setPlanDate] = useState(selectedDate);
  const [dueDate, setDueDate] = useState('');
  const [colorKey, setColorKey] = useState<CalendarColorKey>('');
  const [iconKey, setIconKey] = useState<CalendarIconKey>('');
  const [repeatRule, setRepeatRule] = useState<'none' | 'yearly'>('none');
  const [isPinned, setIsPinned] = useState(false);
  const [note, setNote] = useState('');

  // 严格公私分离：开启公开投影必须独立填写 publicTitle
  const [isPublic, setIsPublic] = useState(false);
  const [publicTitle, setPublicTitle] = useState('');
  const [publicSummary, setPublicSummary] = useState('');
  const [publicCountdown, setPublicCountdown] = useState(false);

  useEffect(() => {
    if (editingItem) {
      setExpanded(true);
      setTitle(editingItem.title);
      setKind(editingItem.kind);
      setPlanDate(editingItem.plan_date.slice(0, 10));
      setDueDate(editingItem.due_date ? editingItem.due_date.slice(0, 10) : '');
      setColorKey(editingItem.color_key ?? '');
      setIconKey(editingItem.icon_key ?? '');
      setRepeatRule(editingItem.repeat_rule ?? 'none');
      setIsPinned(Boolean(editingItem.is_pinned));
      setNote(editingItem.note ?? '');
      setIsPublic(editingItem.visibility === 'public');
      setPublicTitle(editingItem.public_title ?? '');
      setPublicSummary(editingItem.public_summary ?? '');
      setPublicCountdown(Boolean(editingItem.public_countdown));
    } else {
      setPlanDate(selectedDate);
    }
  }, [editingItem, selectedDate]);

  const resetForm = () => {
    setTitle('');
    setKind('event');
    setPlanDate(selectedDate);
    setDueDate('');
    setColorKey('');
    setIconKey('');
    setRepeatRule('none');
    setIsPinned(false);
    setNote('');
    setIsPublic(false);
    setPublicTitle('');
    setPublicSummary('');
    setPublicCountdown(false);
    onCancelEdit?.();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    if (isPublic && !publicTitle.trim()) {
      toast({
        tone: 'error',
        message: '公开投影需要单独填写「公开展示标题」，避免误把私人事项直接公开',
      });
      return;
    }

    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        kind,
        plan_date: planDate || selectedDate,
        due_date: dueDate || null,
        visibility: (isPublic ? 'public' : 'private') as 'public' | 'private',
        public_title: isPublic ? publicTitle.trim() : '',
        public_summary: isPublic ? publicSummary.trim() : '',
        note: note.trim(),
        color_key: colorKey,
        icon_key: iconKey,
        repeat_rule: repeatRule,
        is_pinned: isPinned,
        public_countdown: isPublic ? publicCountdown : false,
      };

      const saved = editingItem
        ? await api.updateOwnerCalendarItem(editingItem.id, payload)
        : await api.createOwnerCalendarItem({ ...payload, is_done: false, source_entry_id: null });

      toast({
        tone: 'success',
        message: editingItem
          ? `已更新「${saved.title}」`
          : `已标记到 ${saved.plan_date.slice(0, 10)}${isPublic ? '（已公开投影）' : '（仅自己可见）'}`,
      });
      resetForm();
      if (!editingItem) setExpanded(false);
      onSaved(saved);
    } catch (err) {
      toast({ tone: 'error', message: err instanceof Error ? err.message : '保存失败' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl border border-line bg-surface-subtle/70 p-3.5 space-y-3"
    >
      {/* 极速一行输入栏 */}
      <div className="flex items-center gap-2">
        <input
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onFocus={() => setExpanded(true)}
          placeholder={`给 ${selectedDate.slice(5)} 写一件事件、心情或安排...`}
          className="flex-1 min-w-0 rounded-xl border border-line bg-surface-solid px-3 py-2 text-xs sm:text-sm text-ink placeholder:text-muted outline-none focus:border-life"
        />
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          title="展开/收起贴纸、颜色与公开设置"
          className={`min-h-[36px] min-w-[36px] rounded-xl border inline-flex items-center justify-center cursor-pointer transition-colors ${
            expanded
              ? 'border-life/40 bg-life-soft text-life'
              : 'border-line bg-surface-solid text-muted hover:text-ink'
          }`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
        </button>
        <button
          type="submit"
          disabled={saving || !title.trim()}
          className="min-h-[36px] px-3.5 rounded-xl bg-ink text-canvas text-xs font-semibold inline-flex items-center gap-1 cursor-pointer hover:opacity-90 disabled:opacity-50 shrink-0"
        >
          <Plus className="w-3.5 h-3.5" /> {editingItem ? '保存' : '记下'}
        </button>
      </div>

      {/* 展开详细选项（贴纸 / 颜色 / 类型 / 公私投影） */}
      {expanded && (
        <div className="space-y-3 pt-1 text-xs">
          {/* 类型快选 */}
          <div className="flex flex-wrap gap-1.5">
            {CALENDAR_KINDS.map((k) => (
              <button
                key={k.key}
                type="button"
                onClick={() => {
                  setKind(k.key);
                  if (k.key === 'anniversary') setRepeatRule('yearly');
                }}
                className={`px-2.5 py-1 rounded-full border cursor-pointer transition-colors ${
                  kind === k.key
                    ? 'bg-ink text-canvas border-ink font-semibold'
                    : 'bg-surface-solid border-line text-muted hover:text-ink'
                }`}
              >
                {k.label}
              </button>
            ))}
          </div>

          {/* 6 色标 + 极简贴纸图标 */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] text-muted mr-0.5">色标</span>
              {CALENDAR_COLORS.map((c) => (
                <button
                  key={c.key}
                  type="button"
                  onClick={() => setColorKey(colorKey === c.key ? '' : c.key)}
                  title={c.label}
                  aria-label={c.label}
                  className={`w-5 h-5 rounded-full ${c.dot} cursor-pointer transition-transform ${
                    colorKey === c.key ? 'scale-115 ring-2 ring-offset-2 ring-ink' : 'opacity-75 hover:opacity-100'
                  }`}
                />
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1">
              {CALENDAR_STICKERS.slice(0, 8).map((s) => (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => setIconKey(iconKey === s.key ? '' : s.key)}
                  title={s.label}
                  aria-label={`贴纸：${s.label}`}
                  className={`w-7 h-7 rounded-lg border inline-flex items-center justify-center cursor-pointer transition-colors ${
                    iconKey === s.key
                      ? 'bg-life-soft border-life text-life'
                      : 'bg-surface-solid border-line text-muted hover:text-ink'
                  }`}
                >
                  <CalendarSticker iconKey={s.key} className="w-3.5 h-3.5" />
                </button>
              ))}
            </div>
          </div>

          {/* 日期 + 截止日 + 每年重复/置顶 */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <label className="space-y-1">
              <span className="text-[11px] text-muted">标注日期</span>
              <input
                type="date"
                required
                value={planDate}
                onChange={(e) => setPlanDate(e.target.value)}
                className="w-full rounded-lg border border-line bg-surface-solid px-2 py-1.5 font-mono text-ink"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-muted">截止日（选填）</span>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full rounded-lg border border-line bg-surface-solid px-2 py-1.5 font-mono text-ink"
              />
            </label>
            <label className="flex items-center gap-1.5 pt-5 cursor-pointer text-ink">
              <input
                type="checkbox"
                checked={repeatRule === 'yearly'}
                onChange={(e) => setRepeatRule(e.target.checked ? 'yearly' : 'none')}
                className="accent-life"
              />
              <Repeat className="w-3 h-3 text-muted" /> 每年纪念
            </label>
            <label className="flex items-center gap-1.5 pt-5 cursor-pointer text-ink">
              <input
                type="checkbox"
                checked={isPinned}
                onChange={(e) => setIsPinned(e.target.checked)}
                className="accent-life"
              />
              置顶到今日手帐
            </label>
          </div>

          <textarea
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="私人详细备注（绝不会对外公开）"
            className="w-full rounded-xl border border-line bg-surface-solid p-2.5 text-xs text-ink outline-none focus:border-life"
          />

          {/* 严格公开投影区 */}
          <div className="rounded-xl border border-line bg-surface-solid/80 p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 font-medium text-ink cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPublic}
                  onChange={(e) => setIsPublic(e.target.checked)}
                  className="accent-life"
                />
                {isPublic ? (
                  <span className="inline-flex items-center gap-1 text-life">
                    <Eye className="w-3.5 h-3.5" /> 开启公开投影（需单独填写公开文案）
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-muted">
                    <Lock className="w-3.5 h-3.5" /> 默认仅自己可见（安全私密）
                  </span>
                )}
              </label>

              {editingItem && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-muted hover:text-ink cursor-pointer"
                >
                  取消编辑
                </button>
              )}
            </div>

            {isPublic && (
              <div className="space-y-2 pt-1">
                <input
                  required={isPublic}
                  value={publicTitle}
                  onChange={(e) => setPublicTitle(e.target.value)}
                  placeholder="必填：访客看到的简短公开标题（绝不自动复制私人标题）"
                  className="w-full rounded-lg border border-life/40 bg-life-soft/30 px-2.5 py-1.5 text-ink outline-none focus:border-life"
                />
                <input
                  value={publicSummary}
                  onChange={(e) => setPublicSummary(e.target.value)}
                  placeholder="选填：访客看到的简短说明"
                  className="w-full rounded-lg border border-line bg-surface-solid px-2.5 py-1.5 text-ink outline-none focus:border-life"
                />
                <label className="inline-flex items-center gap-1.5 text-ink cursor-pointer">
                  <input
                    type="checkbox"
                    checked={publicCountdown}
                    onChange={(e) => setPublicCountdown(e.target.checked)}
                    className="accent-life"
                  />
                  加入公开期待倒计时条
                </label>

                {publicTitle.trim() && (
                  <div className="rounded-lg bg-surface-subtle px-2.5 py-1.5 text-[11px] text-muted border border-dashed border-line">
                    访客视角预览：<strong className="text-ink">{publicTitle.trim()}</strong>
                    {publicSummary.trim() ? ` · ${publicSummary.trim()}` : ''}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </form>
  );
}
