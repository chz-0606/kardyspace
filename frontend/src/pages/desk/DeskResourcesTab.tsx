import { useState } from 'react';
import { ExternalLink, Pencil, Plus, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import type { OwnerResource, PublicResource, Visibility } from '@/types/api';

interface DeskResourcesTabProps {
  resources: OwnerResource[];
  onChanged: (msg: string) => void;
  onError: (msg: string) => void;
}

const CAT_LABELS: Record<PublicResource['category'], string> = {
  dev: '开发工具',
  design: '设计与字体',
  robotics: 'ROS 2 / 机器人',
  photo: '摄影与后期',
  reading: '方法与阅读',
};

const STATUS_LABELS: Record<PublicResource['status'], string> = {
  using: '主力在用',
  occasional: '偶尔备选',
  archived: '已归档',
};

export function DeskResourcesTab({ resources, onChanged, onError }: DeskResourcesTabProps) {
  const [editingId, setEditingId] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [category, setCategory] = useState<PublicResource['category']>('dev');
  const [status, setStatus] = useState<PublicResource['status']>('using');
  const [visibility, setVisibility] = useState<Visibility>('public');
  const [myTake, setMyTake] = useState('');
  const [tips, setTips] = useState('');

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setUrl('');
    setCategory('dev');
    setStatus('using');
    setVisibility('public');
    setMyTake('');
    setTips('');
  };

  const loadForEdit = (r: OwnerResource) => {
    setEditingId(r.id);
    setName(r.name);
    setUrl(r.url);
    setCategory(r.category);
    setStatus(r.status);
    setVisibility(r.visibility);
    setMyTake(r.my_take);
    setTips(r.tips);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !url.trim()) return;
    if (!/^https?:\/\/\S+$/i.test(url.trim())) {
      onError('资源链接请以 http:// 或 https:// 开头');
      return;
    }
    try {
      const payload = {
        name: name.trim(),
        url: url.trim(),
        category,
        status,
        visibility,
        my_take: myTake.trim(),
        tips: tips.trim(),
      };
      if (editingId) {
        await api.updateOwnerResource(editingId, payload);
        onChanged(`已更新共享资源「${payload.name}」`);
      } else {
        await api.createOwnerResource(payload);
        onChanged(`已新增共享资源「${payload.name}」`);
      }
      resetForm();
    } catch (err) {
      onError(err instanceof Error ? err.message : '保存资源失败');
    }
  };

  const handleDelete = async (r: OwnerResource) => {
    try {
      await api.deleteOwnerResource(r.id);
      if (editingId === r.id) resetForm();
      setConfirmDeleteId(null);
      onChanged(`已删除共享资源「${r.name}」`);
    } catch (err) {
      onError(err instanceof Error ? err.message : '删除资源失败');
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <form onSubmit={handleSubmit} className="lg:col-span-5 glass-card rounded-2xl p-5 space-y-3.5 h-fit">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-ink">{editingId ? '编辑共享资源' : '新增共享资源'}</h2>
          {editingId && (
            <button type="button" onClick={resetForm} className="text-xs text-muted hover:text-ink cursor-pointer">
              取消编辑
            </button>
          )}
        </div>

        <input
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="资源名称（例如：Tailwind CSS v4 文档）"
          className="w-full rounded-xl border border-line bg-surface-solid px-3.5 py-2.5 text-sm text-ink outline-none focus:border-life"
        />

        <input
          required
          type="url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://example.com"
          className="w-full rounded-xl border border-line bg-surface-solid px-3.5 py-2 text-xs font-mono text-ink outline-none focus:border-life"
        />

        <div className="grid grid-cols-3 gap-2 text-xs">
          <label className="space-y-1">
            <span className="text-muted">分类</span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as PublicResource['category'])}
              className="w-full rounded-xl border border-line bg-surface-solid px-2 py-2 text-ink"
            >
              {Object.entries(CAT_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-muted">使用状态</span>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as PublicResource['status'])}
              className="w-full rounded-xl border border-line bg-surface-solid px-2 py-2 text-ink"
            >
              {Object.entries(STATUS_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-muted">可见性</span>
            <select
              value={visibility}
              onChange={(e) => setVisibility(e.target.value as Visibility)}
              className="w-full rounded-xl border border-line bg-surface-solid px-2 py-2 text-ink"
            >
              <option value="public">公开展示</option>
              <option value="private">仅自己可见</option>
            </select>
          </label>
        </div>

        <textarea
          rows={2}
          value={myTake}
          onChange={(e) => setMyTake(e.target.value)}
          placeholder="我拿它干嘛（一句话推荐理由）"
          className="w-full rounded-xl border border-line bg-surface-solid p-3 text-xs text-ink outline-none focus:border-life"
        />

        <textarea
          rows={2}
          value={tips}
          onChange={(e) => setTips(e.target.value)}
          placeholder="使用技巧或避坑建议（选填）"
          className="w-full rounded-xl border border-line bg-surface-solid p-3 text-xs text-ink outline-none focus:border-life"
        />

        <button
          type="submit"
          className="w-full min-h-[40px] rounded-xl bg-ink text-canvas text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-90"
        >
          <Plus className="w-3.5 h-3.5" /> {editingId ? '保存资源修改' : '加入共享资源库'}
        </button>
      </form>

      <div className="lg:col-span-7 glass-card rounded-2xl p-5 space-y-3">
        <h2 className="text-sm font-bold text-ink">共享资源清单（{resources.length}）</h2>
        <div className="space-y-2.5">
          {resources.map((r) => (
            <div
              key={r.id}
              className="rounded-xl border border-line bg-surface-solid/85 p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={r.url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-sm font-bold text-ink hover:text-life inline-flex items-center gap-1"
                  >
                    {r.name} <ExternalLink className="w-3.5 h-3.5 text-muted" />
                  </a>
                  <span className="px-2 py-0.5 rounded-full bg-surface-subtle border border-line text-[10px] text-ink">
                    {CAT_LABELS[r.category] ?? r.category}
                  </span>
                  <span className="text-[11px] font-mono text-life">{STATUS_LABELS[r.status]}</span>
                  <span className="text-[11px] font-mono text-muted">
                    · {r.visibility === 'public' ? '公开' : '私密'}
                  </span>
                </div>
                {r.my_take && <p className="text-xs text-ink">{r.my_take}</p>}
                {r.tips && <p className="text-xs text-muted">避坑：{r.tips}</p>}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => loadForEdit(r)}
                  className="min-h-[32px] px-2.5 py-1 rounded-lg border border-line text-xs text-ink hover:border-life inline-flex items-center gap-1 cursor-pointer"
                >
                  <Pencil className="w-3 h-3" /> 编辑
                </button>
                {confirmDeleteId === r.id ? (
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleDelete(r)}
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
                    onClick={() => setConfirmDeleteId(r.id)}
                    aria-label={`删除 ${r.name}`}
                    className="min-h-[32px] px-2 py-1 rounded-lg border border-line text-xs text-muted hover:text-explore cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
