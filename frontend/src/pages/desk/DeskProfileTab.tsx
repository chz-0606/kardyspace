import { useEffect, useState } from 'react';
import { Download, Eye, KeyRound, LogOut, Plus, RotateCcw, Save, Sliders, Sparkles, Trash2 } from 'lucide-react';
import { api, IS_MOCK_MODE } from '@/lib/api';
import { getTodayIso } from '@/lib/date';
import { useAuth } from '@/hooks/useAuth';
import { DEFAULT_COVER_CONFIG, normalizeCoverConfig, preloadCoverStage, useCover } from '@/hooks/useCover';
import type { CoverConfig, PublicProfile } from '@/types/api';

interface DeskProfileTabProps {
  profile: PublicProfile | null;
  onChanged: (msg: string) => void;
  onError: (msg: string) => void;
}

export function DeskProfileTab({ profile, onChanged, onError }: DeskProfileTabProps) {
  const { logoutAll } = useAuth();
  const { replayCover, syncCoverConfig } = useCover();
  const [draft, setDraft] = useState<PublicProfile | null>(() =>
    profile ? { ...structuredClone(profile), cover: normalizeCoverConfig(profile.cover) } : null,
  );
  const [saving, setSaving] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  // 账号改密表单
  const [oldPwd, setOldPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [changingPwd, setChangingPwd] = useState(false);

  useEffect(() => {
    if (profile) {
      setDraft({ ...structuredClone(profile), cover: normalizeCoverConfig(profile.cover) });
    }
  }, [profile]);

  if (!draft) return null;

  const coverDraft: CoverConfig = normalizeCoverConfig(draft.cover);
  const patchCover = (patch: Partial<CoverConfig>) => {
    setDraft({
      ...draft,
      cover: { ...coverDraft, ...patch },
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = await api.updateOwnerProfile({
        ...draft,
        cover: coverDraft,
        now: {
          ...draft.now,
          updated_at: getTodayIso(),
        },
      });
      syncCoverConfig(normalizeCoverConfig(updated.cover ?? coverDraft));
      onChanged('已更新站点名片、开屏封面设置、/now 近况与 /uses 清单（全站已同步）');
    } catch (err) {
      onError(err instanceof Error ? err.message : '保存个人资料失败');
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPwd.length < 6) {
      onError('新密码长度至少 6 位');
      return;
    }
    setChangingPwd(true);
    try {
      await api.changePassword(oldPwd, newPwd);
      setOldPwd('');
      setNewPwd('');
      onChanged('密码已更新，其他已登录设备的会话已自动吊销');
    } catch (err) {
      onError(err instanceof Error ? err.message : '修改密码失败');
    } finally {
      setChangingPwd(false);
    }
  };

  const handleExport = async () => {
    try {
      const data = await api.exportOwnerData();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `kardyspace-backup-${getTodayIso()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      onChanged('已导出全站结构化 JSON 备份（不含密码与会话）');
    } catch (err) {
      onError(err instanceof Error ? err.message : '导出备份失败');
    }
  };

  const handleResetDemo = () => {
    api.resetMockData();
    syncCoverConfig(DEFAULT_COVER_CONFIG);
    setConfirmReset(false);
    onChanged('已恢复本地演示初始数据');
  };

  return (
    <div className="space-y-5">
      <form onSubmit={handleSave} className="space-y-5">
        {/* 开屏封面与 3D 冰晶星环设置（置顶直达，支持立即预览与一键保存） */}
        <div className="glass-card rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-ink inline-flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-life" /> 开屏封面与 3D 冰晶星环（越过晨昏线）
              </h2>
              <p className="text-xs text-muted mt-0.5">
                每个新标签页首次访问首页自动呈现一次；白昼为高空破晓晨雾降落，18:00 后或系统深色下自动呈现深空星夜。
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onMouseEnter={preloadCoverStage}
                onFocus={preloadCoverStage}
                onClick={() => replayCover(coverDraft)}
                className="min-h-[34px] px-3.5 py-1.5 rounded-xl bg-life-soft text-life border border-life/30 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:opacity-90"
              >
                <Eye className="w-3.5 h-3.5" /> 立即预览当前效果
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[34px] px-3.5 py-1.5 rounded-xl bg-ink text-canvas text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:opacity-90 disabled:opacity-60"
              >
                <Save className="w-3.5 h-3.5" /> {saving ? '保存中...' : '保存封面设置'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <label className="flex items-start justify-between gap-3 rounded-xl border border-line bg-surface-solid/75 p-3.5 cursor-pointer">
              <div className="space-y-0.5">
                <div className="font-semibold text-ink">启用动态开屏封面</div>
                <div className="text-muted leading-relaxed">新标签页首进首页时展示，关闭后直接进入主页。</div>
              </div>
              <input
                type="checkbox"
                checked={coverDraft.enabled}
                onChange={(e) => patchCover({ enabled: e.target.checked })}
                className="mt-1 h-4 w-4 accent-[var(--accent-life)] cursor-pointer shrink-0"
              />
            </label>

            <label className="flex items-start justify-between gap-3 rounded-xl border border-line bg-surface-solid/75 p-3.5 cursor-pointer">
              <div className="space-y-0.5">
                <div className="font-semibold text-ink">展示 3D 冰晶星环</div>
                <div className="text-muted leading-relaxed">开启后在行星四周渲染高写实 Cassini 冰晶微环与柔和半影。</div>
              </div>
              <input
                type="checkbox"
                checked={coverDraft.show_ring}
                onChange={(e) => patchCover({ show_ring: e.target.checked })}
                className="mt-1 h-4 w-4 accent-[var(--accent-life)] cursor-pointer shrink-0"
              />
            </label>

            <label className="flex items-start justify-between gap-3 rounded-xl border border-line bg-surface-solid/75 p-3.5 cursor-pointer">
              <div className="space-y-0.5">
                <div className="font-semibold text-ink">展示写实天文星图</div>
                <div className="text-muted leading-relaxed">在深空区域渲染星等分级亮星与抽丝演化光学细丝。</div>
              </div>
              <input
                type="checkbox"
                checked={coverDraft.show_constellations}
                onChange={(e) => patchCover({ show_constellations: e.target.checked })}
                className="mt-1 h-4 w-4 accent-[var(--accent-life)] cursor-pointer shrink-0"
              />
            </label>
          </div>
        </div>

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

          <div className="lg:col-span-6 glass-card rounded-2xl p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-ink">/now 此刻近况（首页焦段同步）</h2>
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
              <span className="text-xs text-muted">近期关注条目</span>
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

        {/* 外部链接 */}
        <div className="glass-card rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-ink">名片背面联系方式与外链</h2>
            <button
              type="button"
              onClick={() =>
                setDraft({
                  ...draft,
                  links: [...draft.links, { label: '新链接', handle: '@kardy', url: 'https://example.com' }],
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
                  placeholder="平台名"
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

        {/* /uses 清单 */}
        <div className="glass-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-ink">/uses 好物与日常工具清单</h2>
            <button
              type="button"
              onClick={() =>
                setDraft({
                  ...draft,
                  uses: [...draft.uses, { category: '新分组', items: [{ name: '物品名', detail: '用途', note: '' }] }],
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
                        placeholder="名称"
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
                        placeholder="说明"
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

        <div className="glass-card rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-2.5 text-xs text-muted max-w-xl">
            <Sliders className="w-4 h-4 text-life shrink-0 mt-0.5" />
            <div>
              改顶部导航显隐或首页 Bento 开关请改 <code className="font-mono text-ink">frontend/src/config/site.ts</code>；
              调浅色晨光渐变色请改 <code className="font-mono text-ink">frontend/src/styles/tokens.css</code>。
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="min-h-[40px] px-5 py-2 rounded-xl bg-ink text-canvas text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:opacity-90 disabled:opacity-60"
          >
            <Save className="w-3.5 h-3.5" /> {saving ? '保存中...' : '保存个人资料'}
          </button>
        </div>
      </form>

      {/* 账号安全、改密、多端退出与全站数据一键导出 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form onSubmit={handleChangePassword} className="lg:col-span-6 glass-card rounded-2xl p-5 space-y-3 text-xs">
          <h2 className="text-sm font-bold text-ink inline-flex items-center gap-1.5">
            <KeyRound className="w-4 h-4 text-explore" /> 修改站主密码（修改后自动踢出其他设备）
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="password"
              required
              value={oldPwd}
              onChange={(e) => setOldPwd(e.target.value)}
              placeholder="当前旧密码"
              className="rounded-xl border border-line bg-surface-solid px-3 py-2 text-ink"
            />
            <input
              type="password"
              required
              minLength={6}
              value={newPwd}
              onChange={(e) => setNewPwd(e.target.value)}
              placeholder="新密码（至少 6 位）"
              className="rounded-xl border border-line bg-surface-solid px-3 py-2 text-ink"
            />
          </div>
          <button
            type="submit"
            disabled={changingPwd}
            className="min-h-[36px] px-4 py-1.5 rounded-xl bg-explore-soft text-explore border border-explore/30 font-semibold cursor-pointer disabled:opacity-50"
          >
            {changingPwd ? '更新中...' : '确认修改密码'}
          </button>
        </form>

        <div className="lg:col-span-6 glass-card rounded-2xl p-5 flex flex-col justify-between gap-3 text-xs">
          <div>
            <h2 className="text-sm font-bold text-ink">数据备份与安全会话</h2>
            <p className="text-muted mt-0.5">随时下载全站内容的结构化 JSON 快照（不含密码与会话），或一键注销全部设备登录态。</p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleExport}
              className="min-h-[38px] px-4 py-1.5 rounded-xl bg-life-soft text-life border border-life/30 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> 导出全站 JSON 备份
            </button>
            <button
              type="button"
              onClick={() => logoutAll()}
              className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-line text-muted hover:text-explore inline-flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" /> 退出全部设备
            </button>
            {IS_MOCK_MODE &&
              (confirmReset ? (
                <div className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleResetDemo}
                    className="min-h-[38px] px-3 py-1.5 rounded-xl bg-explore text-white font-semibold cursor-pointer"
                  >
                    确认恢复默认
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="min-h-[38px] px-2.5 py-1.5 rounded-xl border border-line text-muted cursor-pointer"
                  >
                    取消
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-line text-muted hover:text-explore inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> 恢复演示数据
                </button>
              ))}
          </div>
        </div>
      </div>
    </div>
  );
}
