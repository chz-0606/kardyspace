import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { m } from 'motion/react';
import {
  Copy,
  Download,
  FileText,
  Flame,
  KeyRound,
  Link2,
  Paperclip,
  Send,
  Trash2,
  Upload,
} from 'lucide-react';
import { api } from '@/lib/api';
import { formatCnDateTime } from '@/lib/date';
import { PAGE_TRANSITION } from '@/lib/motion';
import { formatBytes } from '@/lib/utils';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/components/common/ToastProvider';
import type { DropItem, PublicDropPickup } from '@/types/api';

/**
 * 跨设备云中转站 / 临时投递箱（/drop 与 /drop?code=XXXX）
 * - 访客凭 4 位提取码即可取走指定文本或文件（无码不可见，防爆破限流）
 * - 站主登录后支持极速粘贴文本/链接或拖入小文件（支持 24h 自动焚毁与阅后即焚）
 */
export default function DropBoxPage() {
  const [searchParams] = useSearchParams();
  const { authenticated } = useAuth();
  const { toast } = useToast();

  // 公开凭码取件态
  const [codeInput, setCodeInput] = useState((searchParams.get('code') ?? '').toUpperCase());
  const [pickup, setPickup] = useState<PublicDropPickup | null>(null);
  const [pickupLoading, setPickupLoading] = useState(false);
  const [pickupError, setPickupError] = useState('');

  // 站主发件箱态
  const [drops, setDrops] = useState<DropItem[]>([]);
  const [tab, setTab] = useState<'text' | 'file'>('text');
  const [title, setTitle] = useState('');
  const [contentText, setContentText] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [ttlHours, setTtlHours] = useState<'24' | '168' | 'never'>('24');
  const [generateCode, setGenerateCode] = useState(true);
  const [burnAfterRead, setBurnAfterRead] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const autoPickedRef = useRef<string | null>(null);

  const loadDrops = useCallback(() => {
    if (!authenticated) {
      setDrops([]);
      return;
    }
    api
      .getOwnerDrops()
      .then(setDrops)
      .catch(() => {});
  }, [authenticated]);

  useEffect(() => {
    loadDrops();
  }, [loadDrops]);

  const handlePickup = useCallback(
    async (rawCode?: string) => {
      const target = (rawCode ?? codeInput).trim().toUpperCase();
      if (!target) return;
      setPickupLoading(true);
      setPickupError('');
      setPickup(null);
      try {
        const res = await api.pickupDrop(target);
        setPickup(res);
        if (res.burn_after_read) {
          toast({
            tone: 'info',
            message:
              res.kind === 'file'
                ? '该文件设为「阅后即焚」：点击下方下载完成取件后即刻自动销毁'
                : '该文本设为「阅后即焚」，已展示并自动销毁',
          });
          loadDrops();
        }
      } catch (err) {
        setPickupError(err instanceof Error ? err.message : '提取码无效或已过期');
      } finally {
        setPickupLoading(false);
      }
    },
    [codeInput, toast, loadDrops],
  );

  // URL 带 ?code=XXXX 自动尝试提取（StrictMode 下用 ref 防重复触发一次性焚毁）
  useEffect(() => {
    const initial = searchParams.get('code')?.trim().toUpperCase();
    if (initial && initial.length >= 4 && autoPickedRef.current !== initial) {
      autoPickedRef.current = initial;
      setCodeInput(initial);
      void handlePickup(initial);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const copyText = async (text: string, label = '已复制到剪贴板') => {
    try {
      await navigator.clipboard.writeText(text);
      toast({ tone: 'success', message: label });
    } catch {
      toast({ tone: 'error', message: '浏览器拒绝写入剪贴板，请手动选中复制' });
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const ttl = ttlHours === 'never' ? null : Number(ttlHours);
    try {
      let created: DropItem;
      if (tab === 'text') {
        created = await api.createTextDrop({
          title: title.trim() || undefined,
          content_text: contentText,
          ttl_hours: ttl,
          generate_code: generateCode,
          burn_after_read: burnAfterRead,
        });
        setContentText('');
      } else {
        if (!file) {
          toast({ tone: 'error', message: '请先选择要中转的文件或截图' });
          setSubmitting(false);
          return;
        }
        created = await api.createFileDrop({
          file,
          title: title.trim() || undefined,
          ttl_hours: ttl,
          generate_code: generateCode,
          burn_after_read: burnAfterRead,
        });
        setFile(null);
      }
      setTitle('');
      loadDrops();
      toast({
        tone: 'success',
        message: created.pickup_code
          ? `已入箱！4 位提取码：${created.pickup_code}`
          : '已放入跨设备中转站',
      });
    } catch (err) {
      toast({ tone: 'error', message: err instanceof Error ? err.message : '投递失败' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await api.deleteOwnerDrop(id);
      loadDrops();
      toast({ tone: 'info', message: '已从云中转站清除' });
    } catch (err) {
      toast({ tone: 'error', message: err instanceof Error ? err.message : '删除失败' });
    }
  };

  return (
    <m.div {...PAGE_TRANSITION} className="space-y-6">
      <header className="space-y-1">
        <span className="text-xs font-mono text-explore inline-flex items-center gap-1.5">
          <Send className="w-3.5 h-3.5" /> CLOUD DROPBOX · 跨设备云中转站
        </span>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink">
          跨设备剪贴板与临时投递箱
        </h1>
        <p className="text-sm text-muted">
          手机、电脑或朋友之间随手互传文字、链接与小文件——支持 24 小时自动焚毁与 4 位提取码短链。
        </p>
      </header>

      {/* 上层：凭 4 位提取码取件区（所有人可用） */}
      <section className="glass-card rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-ink">凭提取码取件</h2>
            <p className="text-xs text-muted">输入 4 位提取码即可领取对应文字或附件，无码不可浏览任何内容。</p>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handlePickup();
            }}
            className="flex items-center gap-2"
          >
            <input
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value.toUpperCase().slice(0, 8))}
              placeholder="如 K8M2"
              className="w-32 sm:w-36 rounded-xl border border-line bg-surface-solid px-3.5 py-2 font-mono text-sm font-bold tracking-widest uppercase text-center text-ink outline-none focus:border-life"
            />
            <button
              type="submit"
              disabled={pickupLoading || !codeInput.trim()}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-ink text-canvas text-xs font-semibold cursor-pointer hover:opacity-90 disabled:opacity-50"
            >
              {pickupLoading ? '提取中...' : '立即提取'}
            </button>
          </form>
        </div>

        {pickupError && (
          <div className="rounded-xl bg-explore-soft border border-explore/30 px-4 py-2.5 text-xs text-explore">
            {pickupError}
          </div>
        )}

        {pickup && (
          <div className="rounded-2xl border border-life/35 bg-life-soft/30 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-ink inline-flex items-center gap-1.5">
                {pickup.kind === 'text' ? <FileText className="w-4 h-4 text-life" /> : <Paperclip className="w-4 h-4 text-explore" />}
                {pickup.title || pickup.file_name}
              </span>
              <div className="flex items-center gap-2 font-mono text-[11px] text-muted">
                <span>{formatBytes(pickup.size_bytes)}</span>
                {pickup.burn_after_read && (
                  <span className="text-explore inline-flex items-center gap-0.5">
                    <Flame className="w-3 h-3" /> 阅后即焚
                  </span>
                )}
              </div>
            </div>

            {pickup.kind === 'text' ? (
              <div className="space-y-2">
                <pre className="rounded-xl bg-surface-solid border border-line p-3.5 text-xs font-mono text-ink whitespace-pre-wrap break-all max-h-60 overflow-y-auto">
                  {pickup.content_text}
                </pre>
                <button
                  type="button"
                  onClick={() => copyText(pickup.content_text)}
                  className="min-h-[34px] px-3.5 py-1.5 rounded-xl bg-ink text-canvas text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" /> 一键复制全部文字
                </button>
              </div>
            ) : (
              pickup.download_url && (
                <a
                  href={pickup.download_url}
                  download={pickup.file_name || 'download'}
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-4 py-2 rounded-xl bg-ink text-canvas text-xs font-semibold hover:opacity-90"
                >
                  <Download className="w-3.5 h-3.5" /> 下载文件：{pickup.file_name}
                </a>
              )
            )}
          </div>
        )}
      </section>

      {/* 下层：站主专属投递与个人跨设备剪贴板 */}
      {authenticated ? (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* 左侧：极速发件箱 */}
          <form onSubmit={handleSend} className="lg:col-span-5 glass-card rounded-3xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-ink">投递新内容（仅站主可发）</h2>
              <div className="inline-flex rounded-xl border border-line bg-surface-subtle p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setTab('text')}
                  className={`px-2.5 py-1 rounded-lg font-medium cursor-pointer ${
                    tab === 'text' ? 'bg-surface-solid text-ink shadow-xs' : 'text-muted'
                  }`}
                >
                  文字 / 链接
                </button>
                <button
                  type="button"
                  onClick={() => setTab('file')}
                  className={`px-2.5 py-1 rounded-lg font-medium cursor-pointer ${
                    tab === 'file' ? 'bg-surface-solid text-ink shadow-xs' : 'text-muted'
                  }`}
                >
                  截图 / 文件
                </button>
              </div>
            </div>

            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="简短备注标题（选填，留空自动截取）"
              className="w-full rounded-xl border border-line bg-surface-solid px-3 py-2 text-xs text-ink outline-none focus:border-life"
            />

            {tab === 'text' ? (
              <textarea
                rows={5}
                required
                value={contentText}
                onChange={(e) => setContentText(e.target.value)}
                placeholder="粘贴任意命令、链接、验证码或大段文本..."
                className="w-full rounded-xl border border-line bg-surface-solid p-3 text-xs font-mono text-ink outline-none focus:border-life"
              />
            ) : (
              <label className="block rounded-2xl border-2 border-dashed border-line hover:border-life bg-surface-subtle/60 p-6 text-center cursor-pointer transition-colors">
                <input
                  type="file"
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  className="hidden"
                />
                <Upload className="w-6 h-6 text-life mx-auto mb-1.5" />
                {file ? (
                  <div className="text-xs font-semibold text-ink">
                    {file.name}（{formatBytes(file.size)}）
                  </div>
                ) : (
                  <div className="text-xs text-muted">点击选择截图、PDF、压缩包或任意文件（上限 25 MB）</div>
                )}
              </label>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
              <label className="space-y-1">
                <span className="text-muted">自动清理</span>
                <select
                  value={ttlHours}
                  onChange={(e) => setTtlHours(e.target.value as '24' | '168' | 'never')}
                  className="w-full rounded-xl border border-line bg-surface-solid px-2.5 py-2 text-ink"
                >
                  <option value="24">24 小时后焚毁</option>
                  <option value="168">7 天后焚毁</option>
                  <option value="never">手动删除前保留</option>
                </select>
              </label>
              <label className="flex items-center gap-1.5 pt-5 text-ink cursor-pointer">
                <input
                  type="checkbox"
                  checked={generateCode}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setGenerateCode(checked);
                    if (!checked) setBurnAfterRead(false);
                  }}
                  className="accent-life"
                />
                生成 4 位提取码
              </label>
              <label
                className={`flex items-center gap-1.5 pt-5 ${
                  generateCode ? 'text-ink cursor-pointer' : 'text-muted opacity-55 cursor-not-allowed'
                }`}
                title={generateCode ? '凭码取件一次后自动销毁' : '需先勾选「生成 4 位提取码」'}
              >
                <input
                  type="checkbox"
                  disabled={!generateCode}
                  checked={generateCode && burnAfterRead}
                  onChange={(e) => setBurnAfterRead(e.target.checked)}
                  className="accent-explore"
                />
                阅后即焚
              </label>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[42px] rounded-xl bg-ink text-canvas text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-90 disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" /> {submitting ? '正在投递...' : '一键投递到云中转站'}
            </button>
          </form>

          {/* 右侧：当前中转记录列表 */}
          <div className="lg:col-span-7 glass-card rounded-3xl p-5 space-y-3">
            <h2 className="text-sm font-bold text-ink">当前中转记录（{drops.length}）</h2>
            {drops.length === 0 ? (
              <div className="py-10 text-center text-xs text-muted">中转站空空如也，从左侧随手扔点什么进来吧。</div>
            ) : (
              <div className="space-y-3">
                {drops.map((d) => {
                  const shareUrl = d.pickup_code
                    ? `${window.location.origin}/drop?code=${d.pickup_code}`
                    : '';
                  return (
                    <div key={d.id} className="rounded-2xl border border-line bg-surface-solid/90 p-4 space-y-2.5">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-ink inline-flex items-center gap-1.5">
                            {d.kind === 'text' ? (
                              <FileText className="w-4 h-4 text-life shrink-0" />
                            ) : (
                              <Paperclip className="w-4 h-4 text-explore shrink-0" />
                            )}
                            <span className="truncate">{d.title || d.file_name}</span>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-muted mt-1">
                            <span>{formatBytes(d.size_bytes)}</span>
                            {d.pickup_code && (
                              <span className="px-2 py-0.5 rounded-md bg-explore-soft text-explore font-bold">
                                提取码：{d.pickup_code}
                              </span>
                            )}
                            {d.burn_after_read && <span className="text-explore">🔥 阅后即焚</span>}
                            {d.expires_at && <span>· 到期 {formatCnDateTime(d.expires_at).slice(5)}</span>}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleDelete(d.id)}
                          aria-label="删除"
                          className="p-1.5 rounded-lg border border-line text-muted hover:text-explore cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {d.kind === 'text' && (
                        <pre className="rounded-xl bg-surface-subtle/80 border border-line/70 p-2.5 text-xs font-mono text-ink whitespace-pre-wrap break-all max-h-32 overflow-y-auto">
                          {d.content_text}
                        </pre>
                      )}

                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        {d.kind === 'text' && (
                          <button
                            type="button"
                            onClick={() => copyText(d.content_text)}
                            className="min-h-[32px] px-3 py-1 rounded-lg bg-life-soft text-life font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Copy className="w-3 h-3" /> 复制文字
                          </button>
                        )}
                        {d.kind === 'file' && d.download_url && (
                          <a
                            href={d.download_url}
                            download={d.file_name || 'file'}
                            className="min-h-[32px] px-3 py-1 rounded-lg bg-life-soft text-life font-semibold inline-flex items-center gap-1"
                          >
                            <Download className="w-3 h-3" /> 下载文件
                          </a>
                        )}
                        {shareUrl && (
                          <button
                            type="button"
                            onClick={() => copyText(shareUrl, `已复制分享链接（提取码 ${d.pickup_code}）`)}
                            className="min-h-[32px] px-3 py-1 rounded-lg border border-line bg-surface-solid hover:border-life text-ink font-medium inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Link2 className="w-3 h-3" /> 复制提取短链
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      ) : (
        <div className="glass-card rounded-3xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-sm font-bold text-ink">这是站主专用的跨设备中转站</h2>
            <p className="text-xs text-muted">登录站主账号后即可跨设备投递文字与临时文件，并生成 4 位提取码分享给好友。</p>
          </div>
          <Link
            to="/login"
            className="min-h-[40px] px-4 py-2 rounded-xl bg-ink text-canvas text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0"
          >
            <KeyRound className="w-3.5 h-3.5" /> 站主登录发件
          </Link>
        </div>
      )}
    </m.div>
  );
}
