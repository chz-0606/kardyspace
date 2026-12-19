import { useEffect, useState } from 'react';
import { Plus, RotateCcw, Save, Sliders, Trash2 } from 'lucide-react';
import { api, IS_MOCK_MODE } from '@/lib/api';
import type { PublicProfile } from '@/types/api';

interface DeskProfileTabProps {
  profile: PublicProfile | null;
  onChanged: (msg: string) => void;
  onError: (msg: string) => void;
}

export function DeskProfileTab({ profile, onChanged, onError }: DeskProfileTabProps) {
  const [draft, setDraft] = useState<PublicProfile | null>(profile);
  const [saving, setSaving] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    if (profile) setDraft(structuredClone(profile));
  }, [profile]);

  if (!draft) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.updateOwnerProfile({
        ...draft,
        now: {
          ...draft.now,
          updated_at: new Date().toISOString().slice(0, 10),
        },
      });
      onChanged('已更新站点名片、/now 近况与 /uses 装备清单（首页与关于页已同步）');
    } catch (err) {
      onError(err instanceof Error ? err.message : '保存个人资料失败');
    } finally {
      setSaving(false);
    }
  };

  const handleResetDemo = () => {
    api.resetMockData();
    setConfirmReset(false);
    onChanged('已恢复本地演示初始数据');
  };

  return (
    <form onSubmit={handleSave} className="space-y-5">
      {/* 1. 基本名片与 /now */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 glass-card rounded-2xl p-5 space-y-3.5">
          <h2 className="text-sm font-bold text-ink">基本信息（首页 &amp; 关于页）</h2>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-muted">站主昵称</span>
              <input
                required
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                className="w-full rounded-xl border border-line bg-surface-solid px-3 py-2 text-ink"
              />
            </label>
            <label className="space-y-1">
              <span className="text-muted">坐标 / 时区</span>
              <input
                value={draft.location}
                onChange={(e) => setDraft({ ...draft, location: e.target.value })}
                className="w-full rounded-xl border border-line bg-surface-solid px-3 py-2 text-ink"
              />
            </label>
          </div>
          <label className="block space-y-1 text-xs">
            <span className="text-muted">一句话签名（Tagline）</span>
            <input
              value={draft.tagline}
              onChange={(e) => setDraft({ ...draft, tagline: e.target.value })}
              className="w-full rounded-xl border border-line bg-surface-solid px-3 py-2 text-ink"
            />
          </label>
          <label className="block space-y-1 text-xs">
            <span className="text-muted">首页与名片简介（Bio）</span>
            <textarea
              rows={3}
              value={draft.bio}
              onChange={(e) => setDraft({ ...draft, bio: e.target.value })}
              className="w-full rounded-xl border border-line bg-surface-solid p-3 text-xs text-ink"
            />
          </label>
        </div>

        {/* /now 近况编辑 */}
        <div className="lg:col-span-6 glass-card rounded-2xl p-5 space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-ink">/now 此刻近况（首页焦段同步展示）</h2>
            <button
              type="button"
              onClick={() =>
                setDraft({
                  ...draft,
                  now: { ...draft.now, focus: [...draft.now.focus, '新的近期小目标...'] },
                })
              }
              className="text-xs font-semibold text-life inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> 加一条焦点
            </button>
          </div>

          <label className="block space-y-1 text-xs">
            <span className="text-muted">总标题</span>
            <input
              value={draft.now.headline}
              onChange={(e) => setDraft({ ...draft, now: { ...draft.now, headline: e.target.value } })}
              className="w-full rounded-xl border border-line bg-surface-solid px-3 py-2 text-ink"
            />
          </label>

          <div className="space-y-2">
            <span className="text-xs text-muted">近期专注条目</span>
            {draft.now.focus.map((item, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  value={item}
                  onChange={(e) => {
                    const next = [...draft.now.focus];
                    next[idx] = e.target.value;
                    setDraft({ ...draft, now: { ...draft.now, focus: next } });
                  }}
                  className="flex-1 rounded-xl border border-line bg-surface-solid px-3 py-1.5 text-xs text-ink"
                />
                <button
                  type="button"
                  onClick={() => {
                    const next = draft.now.focus.filter((_, i) => i !== idx);
                    setDraft({ ...draft, now: { ...draft.now, focus: next } });
                  }}
                  aria-label="删除近况条目"
                  className="p-1.5 rounded-lg border border-line text-muted hover:text-explore cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 2. 外部联系链接 */}
      <div className="glass-card rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-ink">名片背面联系方式与外链</h2>
          <button
            type="button"
            onClick={() =>
              setDraft({
                ...draft,
                links: [...draft.links, { label: '新链接', handle: '@kardy', url: 'https://' }],
              })
            }
            className="text-xs font-semibold text-life inline-flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> 加一行外链
          </button>
        </div>
        <div className="space-y-2">
          {draft.links.map((link, idx) => (
            <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center text-xs">
              <input
                value={link.label}
                onChange={(e) => {
                  const next = [...draft.links];
                  next[idx] = { ...next[idx], label: e.target.value };
                  setDraft({ ...draft, links: next });
                }}
                placeholder="平台名（如 GitHub）"
                className="sm:col-span-3 rounded-xl border border-line bg-surface-solid px-3 py-2 text-ink"
              />
              <input
                value={link.handle}
                onChange={(e) => {
                  const next = [...draft.links];
                  next[idx] = { ...next[idx], handle: e.target.value };
                  setDraft({ ...draft, links: next });
                }}
                placeholder="展示文字"
                className="sm:col-span-3 rounded-xl border border-line bg-surface-solid px-3 py-2 font-mono text-ink"
              />
              <input
                value={link.url}
                onChange={(e) => {
                  const next = [...draft.links];
                  next[idx] = { ...next[idx], url: e.target.value };
                  setDraft({ ...draft, links: next });
                }}
                placeholder="https://... 或 mailto:..."
                className="sm:col-span-5 rounded-xl border border-line bg-surface-solid px-3 py-2 font-mono text-ink"
              />
              <button
                type="button"
                onClick={() => setDraft({ ...draft, links: draft.links.filter((_, i) => i !== idx) })}
                className="sm:col-span-1 min-h-[34px] rounded-xl border border-line text-muted hover:text-explore inline-flex items-center justify-center cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* 3. /uses 装备分组 */}
      <div className="glass-card rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-ink">/uses 软硬件与摄影装备清单</h2>
          <button
            type="button"
            onClick={() =>
              setDraft({
                ...draft,
                uses: [...draft.uses, { category: '新装备分组', items: [{ name: '装备名', detail: '用途', note: '' }] }],
              })
            }
            className="text-xs font-semibold text-life inline-flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> 新建分组
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {draft.uses.map((group, gIdx) => (
            <div key={gIdx} className="rounded-xl border border-line bg-surface-solid/75 p-4 space-y-3 text-xs">
              <div className="flex items-center gap-2">
                <input
                  value={group.category}
                  onChange={(e) => {
                    const next = [...draft.uses];
                    next[gIdx] = { ...next[gIdx], category: e.target.value };
                    setDraft({ ...draft, uses: next });
                  }}
                  className="flex-1 rounded-lg border border-line bg-surface-solid px-2.5 py-1.5 font-bold text-ink"
                />
                <button
                  type="button"
                  onClick={() => {
                    const next = [...draft.uses];
                    next[gIdx] = { ...next[gIdx], items: [...next[gIdx].items, { name: '', detail: '', note: '' }] };
                    setDraft({ ...draft, uses: next });
                  }}
                  className="px-2 py-1 rounded-lg bg-life-soft text-life font-semibold cursor-pointer"
                >
                  + 项
                </button>
                <button
                  type="button"
                  onClick={() => setDraft({ ...draft, uses: draft.uses.filter((_, i) => i !== gIdx) })}
                  className="p-1.5 rounded-lg border border-line text-muted hover:text-explore cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="space-y-2">
                {group.items.map((item, iIdx) => (
                  <div key={iIdx} className="grid grid-cols-12 gap-1.5 items-center">
                    <input
                      value={item.name}
                      onChange={(e) => {
                        const next = [...draft.uses];
                        const items = [...next[gIdx].items];
                        items[iIdx] = { ...items[iIdx], name: e.target.value };
                        next[gIdx] = { ...next[gIdx], items };
                        setDraft({ ...draft, uses: next });
                      }}
                      placeholder="装备名"
                      className="col-span-5 rounded-lg border border-line bg-surface-solid px-2 py-1 text-ink"
                    />
                    <input
                      value={item.detail}
                      onChange={(e) => {
                        const next = [...draft.uses];
                        const items = [...next[gIdx].items];
                        items[iIdx] = { ...items[iIdx], detail: e.target.value };
                        next[gIdx] = { ...next[gIdx], items };
                        setDraft({ ...draft, uses: next });
                      }}
                      placeholder="简短说明"
                      className="col-span-6 rounded-lg border border-line bg-surface-solid px-2 py-1 text-ink"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const next = [...draft.uses];
                        next[gIdx] = { ...next[gIdx], items: next[gIdx].items.filter((_, idx) => idx !== iIdx) };
                        setDraft({ ...draft, uses: next });
                      }}
                      className="col-span-1 text-muted hover:text-explore flex justify-center cursor-pointer"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 底部：保存 + 运维速查 + 演示数据重置 */}
      <div className="glass-card rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-2.5 text-xs text-muted max-w-xl">
          <Sliders className="w-4 h-4 text-life shrink-0 mt-0.5" />
          <div>
            想增删顶部导航栏、隐藏首页某个 Bento 板块或改主标题文案？直接改{' '}
            <code className="font-mono text-ink">frontend/src/config/site.ts</code>；想微调晨光渐变色？直接改{' '}
            <code className="font-mono text-ink">frontend/src/styles/tokens.css</code>。
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {IS_MOCK_MODE &&
            (confirmReset ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleResetDemo}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-explore text-white text-xs font-semibold cursor-pointer"
                >
                  确认清空并恢复默认
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl border border-line text-xs text-muted cursor-pointer"
                >
                  取消
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-line text-xs text-muted hover:text-explore inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" /> 恢复演示默认数据
              </button>
            ))}

          <button
            type="submit"
            disabled={saving}
            className="min-h-[40px] px-5 py-2 rounded-xl bg-ink text-canvas text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:opacity-90 disabled:opacity-60"
          >
            <Save className="w-3.5 h-3.5" /> {saving ? '保存中...' : '保存全部个人资料'}
          </button>
        </div>
      </div>
    </form>
  );
}
