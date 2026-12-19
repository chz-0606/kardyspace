import { useState } from 'react';
import { CheckCircle2, Pencil, Plus, Sparkles, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import type { OwnerCalendarItem } from '@/types/api';

interface DeskCalendarTabProps {
  calendar: OwnerCalendarItem[];
  onChanged: (msg: string) => void;
  onError: (msg: string) => void;
}

const KIND_LABELS: Record<OwnerCalendarItem['kind'], string> = {
  study: '学习任务',
  milestone: '重要节点',
  course: '课程 DDL',
  project: '项目推进',
  life: '生活计划',
  event: '活动日程',
};

export function DeskCalendarTab({ calendar, onChanged, onError }: DeskCalendarTabProps) {
  const [editingId, setEditingId] = useState<number | null>(null);
  const [filter, setFilter] = useState<'all' | 'todo' | 'done'>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<OwnerCalendarItem['kind']>('study');
  const [planDate, setPlanDate] = useState(new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState('');
  const [planPublic, setPlanPublic] = useState(false);
  const [publicTitle, setPublicTitle] = useState('');
  const [publicSummary, setPublicSummary] = useState('');
  const [note, setNote] = useState('');

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setKind('study');
    setPlanDate(new Date().toISOString().slice(0, 10));
    setDueDate('');
    setPlanPublic(false);
    setPublicTitle('');
    setPublicSummary('');
    setNote('');
  };

  const loadForEdit = (c: OwnerCalendarItem) => {
    setEditingId(c.id);
    setTitle(c.title);
    setKind(c.kind);
    setPlanDate(c.plan_date.slice(0, 10));
    setDueDate(c.due_date ? c.due_date.slice(0, 10) : '');
    setPlanPublic(c.visibility === 'public');
    setPublicTitle(c.public_title ?? '');
    setPublicSummary(c.public_summary ?? '');
    setNote(c.note);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    try {
      const payload = {
        title: title.trim(),
        kind,
        plan_date: planDate,
        due_date: dueDate || null,
        visibility: (planPublic ? 'public' : 'private') as 'public' | 'private',
        public_title: planPublic ? publicTitle.trim() || title.trim() : '',
        public_summary: planPublic ? publicSummary.trim() || '公开学习里程碑' : '',
        note: note.trim(),
      };
      if (editingId) {
        await api.updateOwnerCalendarItem(editingId, payload);
        onChanged(`已更新计划「${payload.title}」`);
      } else {
        await api.createOwnerCalendarItem({
          ...payload,
          is_done: false,
          source_entry_id: null,
        });
        onChanged(`已新增「${payload.title}」${planPublic ? '（已同步点亮公开时间轴）' : '（仅自己可见）'}`);
      }
      resetForm();
    } catch (err) {
      onError(err instanceof Error ? err.message : '保存计划失败');
    }
  };

  const handlePromote = async (id: number) => {
    try {
      const draft = await api.promoteCalendarToDraft(id);
      onChanged(`已沉淀为笔记草稿「${draft.title}」（重复点击幂等防重）`);
    } catch (err) {
      onError(err instanceof Error ? err.message : '沉淀草稿失败');
    }
  };

  const handleDelete = async (c: OwnerCalendarItem) => {
    try {
      await api.deleteOwnerCalendarItem(c.id);
      if (editingId === c.id) resetForm();
      setConfirmDeleteId(null);
      onChanged(`已删除计划「${c.title}」`);
    } catch (err) {
      onError(err instanceof Error ? err.message : '删除失败');
    }
  };

  const visible = calendar.filter((c) => {
    if (filter === 'todo') return !c.is_done;
    if (filter === 'done') return c.is_done;
    return true;
  });

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <form onSubmit={handleSubmit} className="lg:col-span-5 glass-card rounded-2xl p-5 space-y-3.5 h-fit">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-ink">{editingId ? '编辑学习计划 / 节点' : '新增学习计划 / 重要节点'}</h2>
          {editingId && (
            <button type="button" onClick={resetForm} className="text-xs text-muted hover:text-ink cursor-pointer">
              取消编辑
            </button>
          )}
        </div>

        <input
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="例如：跑通 Gazebo 自主导航目标点 / 期末复习计划"
          className="w-full rounded-xl border border-line bg-surface-solid px-3.5 py-2.5 text-sm text-ink outline-none focus:border-life"
        />

        <div className="grid grid-cols-3 gap-2 text-xs">
          <label className="space-y-1">
            <span className="text-muted">分类</span>
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value as OwnerCalendarItem['kind'])}
              className="w-full rounded-xl border border-line bg-surface-solid px-2 py-2 text-ink"
            >
              {Object.entries(KIND_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-muted">计划执行日</span>
            <input
              type="date"
              required
              value={planDate}
              onChange={(e) => setPlanDate(e.target.value)}
              className="w-full rounded-xl border border-line bg-surface-solid px-2 py-2 font-mono text-ink"
            />
          </label>
          <label className="space-y-1">
            <span className="text-muted">截止日</span>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="w-full rounded-xl border border-line bg-surface-solid px-2 py-2 font-mono text-ink"
            />
          </label>
        </div>

        <textarea
          rows={3}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="私人备注（绝不会同步到公开日历）"
          className="w-full rounded-xl border border-line bg-surface-solid p-3 text-xs text-ink outline-none focus:border-life"
        />

        <label className="flex items-center gap-2 text-xs text-ink cursor-pointer">
          <input
            type="checkbox"
            checked={planPublic}
            onChange={(e) => setPlanPublic(e.target.checked)}
            className="accent-life"
          />
          同步投影到公开「时间轴日历」（仅公开下方标题与摘要）
        </label>

        {planPublic && (
          <div className="space-y-2 rounded-xl bg-life-soft/45 border border-life/30 p-3 text-xs">
            <input
              value={publicTitle}
              onChange={(e) => setPublicTitle(e.target.value)}
              placeholder="公开展示标题（留空则沿用计划标题）"
              className="w-full rounded-lg border border-line bg-surface-solid px-3 py-1.5 text-ink"
            />
            <input
              value={publicSummary}
              onChange={(e) => setPublicSummary(e.target.value)}
              placeholder="公开一句话说明（选填）"
              className="w-full rounded-lg border border-line bg-surface-solid px-3 py-1.5 text-ink"
            />
          </div>
        )}

        <button
          type="submit"
          className="w-full min-h-[40px] rounded-xl bg-ink text-canvas text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-90"
        >
          <Plus className="w-3.5 h-3.5" /> {editingId ? '保存修改' : '添加到日历计划'}
        </button>
      </form>

      <div className="lg:col-span-7 glass-card rounded-2xl p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-ink">学习计划与时间节点（{visible.length}）</h2>
          <div className="inline-flex rounded-xl border border-line bg-surface-subtle p-0.5 text-xs">
            {(
              [
                ['all', '全部'],
                ['todo', '进行中'],
                ['done', '已完成'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setFilter(k)}
                className={`px-2.5 py-1 rounded-lg font-medium cursor-pointer ${
                  filter === k ? 'bg-surface-solid text-ink shadow-xs' : 'text-muted'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2.5">
          {visible.length === 0 && (
            <div className="py-10 text-center text-xs text-muted">当前筛选下没有日程计划。</div>
          )}
          {visible.map((c) => (
            <div
              key={c.id}
              className="rounded-xl border border-line bg-surface-solid/85 p-4 space-y-2.5"
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={c.is_done}
                      onChange={async (e) => {
                        await api.toggleOwnerCalendarDone(c.id, e.target.checked);
                        onChanged(e.target.checked ? `已完成「${c.title}」` : `已恢复进行中「${c.title}」`);
                      }}
                      className="w-4 h-4 mt-0.5 accent-life shrink-0"
                    />
                    <span className={`text-sm font-bold ${c.is_done ? 'line-through text-muted' : 'text-ink'}`}>
                      {c.title}
                    </span>
                  </label>
                  <div className="text-[11px] font-mono text-muted pl-6 flex flex-wrap gap-x-2 gap-y-0.5">
                    <span className="text-life font-semibold">{KIND_LABELS[c.kind]}</span>
                    <span>计划 {c.plan_date.slice(0, 10)}</span>
                    {c.due_date && <span>· 截止 {c.due_date.slice(0, 10)}</span>}
                    <span>
                      · {c.visibility === 'public' ? `已公开投影（${c.public_title || c.title}）` : '仅自己可见'}
                    </span>
                  </div>
                  {c.note && <p className="text-xs text-muted pl-6">私人备注：{c.note}</p>}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0 pl-6 sm:pl-0">
                  <button
                    type="button"
                    onClick={() => loadForEdit(c)}
                    className="min-h-[32px] px-2.5 py-1 rounded-lg border border-line text-xs text-ink hover:border-life inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Pencil className="w-3 h-3" /> 编辑
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePromote(c.id)}
                    title="标记已完成并幂等生成一篇笔记草稿"
                    className="min-h-[32px] px-2.5 py-1 rounded-lg bg-life-soft text-life text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    {c.output_entry_id ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Sparkles className="w-3.5 h-3.5" />}
                    {c.output_entry_id ? '已沉淀草稿' : '完成并沉淀草稿'}
                  </button>
                  {confirmDeleteId === c.id ? (
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleDelete(c)}
                        className="min-h-[32px] px-2.5 py-1 rounded-lg bg-explore text-white text-xs font-semibold cursor-pointer"
                      >
                        确认删除
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="min-h-[32px] px-2 py-1 rounded-lg border border-line text-xs text-muted cursor-pointer"
                      >
                        取消
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(c.id)}
                      aria-label={`删除 ${c.title}`}
                      className="min-h-[32px] px-2 py-1 rounded-lg border border-line text-xs text-muted hover:text-explore cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
