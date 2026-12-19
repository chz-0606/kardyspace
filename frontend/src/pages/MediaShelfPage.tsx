import { useCallback, useEffect, useState } from 'react';
import { m } from 'motion/react';
import {
  BookOpen,
  Film,
  Gamepad2,
  Lock,
  Music,
  Pencil,
  Plus,
  Sparkles,
  Star,
  Trash2,
  Tv,
  X,
} from 'lucide-react';
import { api } from '@/lib/api';
import { PAGE_TRANSITION, SPRING_SNAPPY } from '@/lib/motion';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/components/common/ToastProvider';
import type {
  OwnerShelfItem,
  PublicShelfItem,
  ShelfAccent,
  ShelfCategory,
  ShelfStatus,
  Visibility,
} from '@/types/api';

const CATEGORIES: { key: 'all' | ShelfCategory; label: string; icon: typeof Film }[] = [
  { key: 'all', label: '全部私藏', icon: Sparkles },
  { key: 'movie', label: '电影', icon: Film },
  { key: 'anime', label: '番剧', icon: Tv },
  { key: 'book', label: '书籍', icon: BookOpen },
  { key: 'game', label: '游戏', icon: Gamepad2 },
  { key: 'music', label: '音乐', icon: Music },
  { key: 'other', label: '其他', icon: Star },
];

const STATUSES: { key: 'all' | ShelfStatus; label: string }[] = [
  { key: 'all', label: '全部状态' },
  { key: 'favorite', label: '强推私藏' },
  { key: 'doing', label: '正在看 / 玩' },
  { key: 'done', label: '已完成' },
  { key: 'wishlist', label: '想看 / 想玩' },
];

const ACCENTS: { key: Exclude<ShelfAccent, ''>; label: string; gradient: string }[] = [
  { key: 'sky', label: '晴空', gradient: 'from-sky-500 via-cyan-500 to-teal-400' },
  { key: 'mint', label: '薄荷', gradient: 'from-emerald-500 via-teal-500 to-cyan-500' },
  { key: 'peach', label: '日落', gradient: 'from-orange-400 via-amber-500 to-rose-400' },
  { key: 'violet', label: '晚霞', gradient: 'from-violet-500 via-purple-500 to-indigo-500' },
  { key: 'rose', label: '玫瑰', gradient: 'from-rose-500 via-pink-500 to-orange-400' },
  { key: 'ink', label: '暗夜', gradient: 'from-slate-700 via-slate-800 to-zinc-900' },
];

const ACCENT_MAP = Object.fromEntries(ACCENTS.map((a) => [a.key, a.gradient])) as Record<
  Exclude<ShelfAccent, ''>,
  string
>;

const CAT_LABEL: Record<ShelfCategory, string> = {
  movie: '电影',
  anime: '番剧',
  book: '书籍',
  game: '游戏',
  music: '音乐',
  other: '私藏',
};

const STATUS_LABEL: Record<ShelfStatus, string> = {
  favorite: '强推',
  doing: '进行中',
  done: '已完成',
  wishlist: '想体验',
};

/**
 * 多元兴趣私藏架（/shelf）
 * - 极简运维：无需找海报封面，留空即自动生成高颜值渐变卡片；站主登录后可直接在页内 10 秒增删改
 */
export default function MediaShelfPage() {
  const { authenticated } = useAuth();
  const { toast } = useToast();

  const [items, setItems] = useState<(PublicShelfItem & { visibility?: Visibility })[]>([]);
  const [loading, setLoading] = useState(true);
  const [cat, setCat] = useState<'all' | ShelfCategory>('all');
  const [status, setStatus] = useState<'all' | ShelfStatus>('all');

  // 站主内联极速编辑面板
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ShelfCategory>('movie');
  const [creator, setCreator] = useState('');
  const [itemStatus, setItemStatus] = useState<ShelfStatus>('favorite');
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [coverUrl, setCoverUrl] = useState('');
  const [accentColor, setAccentColor] = useState<Exclude<ShelfAccent, ''>>('sky');
  const [visibility, setVisibility] = useState<Visibility>('public');
  const [saving, setSaving] = useState(false);

  const loadShelf = useCallback(
    (signal?: AbortSignal) => {
      setLoading(true);
      if (!authenticated) {
        setItems((prev) => prev.filter((item) => item.visibility !== 'private'));
      }
      const req = authenticated
        ? api.getOwnerShelf()
        : api.getShelf({ category: cat, status }, signal);
      req
        .then((list) => {
          if (!signal?.aborted) setItems(list);
        })
        .catch(() => {
          if (!signal?.aborted) {
            if (!authenticated) setItems([]);
            toast({ tone: 'error', message: '加载私藏架失败' });
          }
        })
        .finally(() => {
          if (!signal?.aborted) setLoading(false);
        });
    },
    [authenticated, cat, status, toast],
  );

  useEffect(() => {
    const controller = new AbortController();
    loadShelf(controller.signal);
    return () => controller.abort();
  }, [loadShelf]);

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setCategory('movie');
    setCreator('');
    setItemStatus('favorite');
    setRating(5);
    setComment('');
    setCoverUrl('');
    setAccentColor('sky');
    setVisibility('public');
  };

  const openEdit = (item: OwnerShelfItem | (PublicShelfItem & { visibility?: Visibility })) => {
    setEditingId(item.id);
    setTitle(item.title);
    setCategory(item.category);
    setCreator(item.creator);
    setItemStatus(item.status);
    setRating(item.rating);
    setComment(item.comment);
    setCoverUrl(item.cover_url);
    setAccentColor(
      item.accent_color && item.accent_color in ACCENT_MAP
        ? (item.accent_color as Exclude<ShelfAccent, ''>)
        : 'sky',
    );
    setVisibility(item.visibility ?? 'public');
    setDrawerOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        category,
        creator: creator.trim(),
        status: itemStatus,
        rating,
        comment: comment.trim(),
        cover_url: coverUrl.trim(),
        accent_color: accentColor,
        visibility,
      };
      if (editingId) {
        await api.updateOwnerShelf(editingId, payload);
        toast({ tone: 'success', message: `已更新「${payload.title}」` });
      } else {
        await api.createOwnerShelf(payload);
        toast({ tone: 'success', message: `已加入私藏架「${payload.title}」` });
      }
      resetForm();
      setDrawerOpen(false);
      loadShelf();
    } catch (err) {
      toast({ tone: 'error', message: err instanceof Error ? err.message : '保存失败' });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (item: PublicShelfItem) => {
    try {
      await api.deleteOwnerShelf(item.id);
      setConfirmDeleteId(null);
      toast({ tone: 'info', message: `已移除「${item.title}」` });
      loadShelf();
    } catch (err) {
      toast({ tone: 'error', message: err instanceof Error ? err.message : '删除失败' });
    }
  };

  const filtered = items.filter((it) => {
    if (!authenticated && it.visibility === 'private') return false;
    if (cat !== 'all' && it.category !== cat) return false;
    if (status !== 'all' && it.status !== status) return false;
    return true;
  });

  return (
    <m.div {...PAGE_TRANSITION} className="space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1">
          <span className="text-xs font-mono text-explore inline-flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" /> MEDIA SHELF · 多元兴趣私藏架
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink">
            看过的电影、番剧、书与游戏
          </h1>
          <p className="text-sm text-muted">
            不设标签限制，留下一句话短评和自己的私藏评分；不找封面图也能自动生成质感卡片。
          </p>
        </div>

        {authenticated && (
          <button
            type="button"
            onClick={() => {
              if (drawerOpen && !editingId) {
                setDrawerOpen(false);
              } else {
                resetForm();
                setDrawerOpen(true);
              }
            }}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-ink text-canvas text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:opacity-90 shrink-0"
          >
            {drawerOpen ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            {drawerOpen ? '收起表单' : '记一条私藏'}
          </button>
        )}
      </header>

      {/* 站主内联 10 秒极速增改表单 */}
      {authenticated && drawerOpen && (
        <form onSubmit={handleSave} className="glass-card rounded-3xl p-5 space-y-4 border-2 border-life/35">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-ink">{editingId ? '编辑私藏条目' : '新增私藏条目（10 秒极速录入）'}</h2>
            <button
              type="button"
              onClick={() => {
                resetForm();
                setDrawerOpen(false);
              }}
              className="text-xs text-muted hover:text-ink cursor-pointer"
            >
              取消
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <label className="space-y-1 sm:col-span-2">
              <span className="text-muted">名称 *</span>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="例如：星际穿越 / 塞尔达 / 设计心理学"
                className="w-full rounded-xl border border-line bg-surface-solid px-3 py-2 text-ink outline-none focus:border-life"
              />
            </label>
            <label className="space-y-1">
              <span className="text-muted">分类</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ShelfCategory)}
                className="w-full rounded-xl border border-line bg-surface-solid px-3 py-2 text-ink"
              >
                {CATEGORIES.filter((c) => c.key !== 'all').map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-muted">状态</span>
              <select
                value={itemStatus}
                onChange={(e) => setItemStatus(e.target.value as ShelfStatus)}
                className="w-full rounded-xl border border-line bg-surface-solid px-3 py-2 text-ink"
              >
                {STATUSES.filter((s) => s.key !== 'all').map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-muted">作者 / 导演 / 厂商（选填）</span>
              <input
                value={creator}
                onChange={(e) => setCreator(e.target.value)}
                placeholder="选填"
                className="w-full rounded-xl border border-line bg-surface-solid px-3 py-2 text-ink"
              />
            </label>
            <label className="space-y-1">
              <span className="text-muted">封面图链接（留空自动生成质感渐变卡）</span>
              <input
                value={coverUrl}
                onChange={(e) => setCoverUrl(e.target.value)}
                placeholder="https://... 或留空"
                className="w-full rounded-xl border border-line bg-surface-solid px-3 py-2 font-mono text-ink"
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="text-muted">星级</span>
                <select
                  value={rating}
                  onChange={(e) => setRating(Number(e.target.value))}
                  className="w-full rounded-xl border border-line bg-surface-solid px-2.5 py-2 font-mono text-ink"
                >
                  {[5, 4, 3, 2, 1].map((r) => (
                    <option key={r} value={r}>
                      {'★'.repeat(r)} ({r})
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-muted">可见性</span>
                <select
                  value={visibility}
                  onChange={(e) => setVisibility(e.target.value as Visibility)}
                  className="w-full rounded-xl border border-line bg-surface-solid px-2.5 py-2 text-ink"
                >
                  <option value="public">公开展示</option>
                  <option value="private">仅自己可见</option>
                </select>
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2">
              <span className="text-muted">无图封面配色：</span>
              {ACCENTS.map((a) => (
                <button
                  key={a.key}
                  type="button"
                  onClick={() => setAccentColor(a.key)}
                  title={a.label}
                  className={`w-6 h-6 rounded-full bg-gradient-to-br ${a.gradient} cursor-pointer transition-transform ${
                    accentColor === a.key ? 'scale-115 ring-2 ring-offset-2 ring-ink' : 'opacity-75 hover:opacity-100'
                  }`}
                />
              ))}
            </div>
          </div>

          <textarea
            rows={2}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="一句话短评或当时看完的感受..."
            className="w-full rounded-xl border border-line bg-surface-solid p-3 text-xs text-ink outline-none focus:border-life"
          />

          <button
            type="submit"
            disabled={saving}
            className="min-h-[40px] px-5 py-2 rounded-xl bg-ink text-canvas text-xs font-semibold cursor-pointer hover:opacity-90 disabled:opacity-50"
          >
            {saving ? '保存中...' : editingId ? '保存修改' : '放入私藏架'}
          </button>
        </form>
      )}

      {/* 分类与状态筛选栏（带共享 layoutId 滑动底板） */}
      <div className="glass-card rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-1">
          {CATEGORIES.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              type="button"
              onClick={() => setCat(key)}
              className="relative px-3 py-1.5 rounded-xl inline-flex items-center gap-1.5 font-medium cursor-pointer"
            >
              {cat === key && (
                <m.span
                  layoutId="shelf-cat-pill"
                  transition={SPRING_SNAPPY}
                  className="absolute inset-0 rounded-xl bg-ink"
                />
              )}
              <span className={`relative z-10 inline-flex items-center gap-1.5 ${cat === key ? 'text-canvas font-semibold' : 'text-muted hover:text-ink'}`}>
                <Icon className="w-3.5 h-3.5" /> {label}
              </span>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {STATUSES.map((s) => (
            <button
              key={s.key}
              type="button"
              onClick={() => setStatus(s.key)}
              className={`px-2.5 py-1 rounded-full border cursor-pointer transition-colors ${
                status === s.key
                  ? 'bg-life-soft border-life/30 text-life font-semibold'
                  : 'border-line bg-surface-solid text-muted hover:text-ink'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {/* 卡片网格 */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3].map((n) => (
            <div key={n} className="glass-card rounded-3xl h-56 animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="glass-card rounded-3xl p-12 text-center space-y-3">
          <p className="text-sm text-muted">当前筛选下还没有私藏记录。</p>
          {(cat !== 'all' || status !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setCat('all');
                setStatus('all');
              }}
              className="px-4 py-1.5 rounded-xl bg-ink text-canvas text-xs font-semibold cursor-pointer"
            >
              查看全部私藏
            </button>
          )}
        </div>
      ) : (
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 items-start">
          {filtered.map((item) => {
            const isHex = /^#[0-9a-f]{3,8}$/i.test(item.accent_color || '');
            const grad = !isHex
              ? (ACCENT_MAP[(item.accent_color || 'sky') as Exclude<ShelfAccent, ''>] ?? ACCENT_MAP.sky)
              : '';
            const customGradStyle = isHex
              ? { backgroundImage: `linear-gradient(135deg, ${item.accent_color}, ${item.accent_color}bb)` }
              : undefined;
            return (
              <m.article
                key={item.id}
                layout
                whileHover={{ y: -3 }}
                transition={SPRING_SNAPPY}
                className="glass-card rounded-3xl overflow-hidden flex flex-col"
              >
                {/* 顶部质感封面区（无封面时自动生成高颜值排版渐变卡） */}
                {item.cover_url ? (
                  <div className="h-44 relative bg-surface-subtle overflow-hidden">
                    <img src={item.cover_url} alt={item.title} className="w-full h-full object-cover" />
                    <div className="absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-black/75 via-black/30 to-transparent text-white flex items-end justify-between gap-2">
                      <span className="text-xs font-mono px-2 py-0.5 rounded-md bg-white/15 backdrop-blur-md">
                        {CAT_LABEL[item.category]} · {STATUS_LABEL[item.status]}
                      </span>
                      <span className="font-mono text-xs text-amber-300">{'★'.repeat(item.rating)}</span>
                    </div>
                  </div>
                ) : (
                  <div
                    style={customGradStyle}
                    className={`h-36 p-5 ${grad ? `bg-gradient-to-br ${grad}` : ''} text-white flex flex-col justify-between relative overflow-hidden`}
                  >
                    <div className="flex items-center justify-between text-[11px] font-mono">
                      <span className="px-2 py-0.5 rounded-full bg-white/20 backdrop-blur-md">
                        {CAT_LABEL[item.category]} · {STATUS_LABEL[item.status]}
                      </span>
                      <span className="text-amber-200 tracking-wider">{'★'.repeat(item.rating)}</span>
                    </div>
                    <div>
                      <h2 className="text-lg font-extrabold leading-snug line-clamp-2 drop-shadow-xs">{item.title}</h2>
                      {item.creator && <p className="text-xs text-white/80 mt-0.5 truncate">{item.creator}</p>}
                    </div>
                  </div>
                )}

                {/* 下方短评与操作区 */}
                <div className="p-4 sm:p-5 space-y-3 flex-1 flex flex-col justify-between">
                  <div className="space-y-1.5">
                    {item.cover_url && (
                      <div>
                        <h2 className="text-base font-bold text-ink">{item.title}</h2>
                        {item.creator && <p className="text-xs text-muted">{item.creator}</p>}
                      </div>
                    )}
                    <p className="text-xs sm:text-sm text-ink/90 leading-relaxed">
                      {item.comment || '留白也是一种喜欢。'}
                    </p>
                  </div>

                  <div className="pt-2.5 border-t border-dashed border-line flex items-center justify-between text-[11px] font-mono text-muted">
                    <span className="inline-flex items-center gap-1.5">
                      <span>{item.occurred_at.slice(0, 10)}</span>
                      {item.visibility === 'private' && (
                        <span className="inline-flex items-center gap-0.5 text-explore">
                          <Lock className="w-3 h-3" /> 私密
                        </span>
                      )}
                    </span>

                    {authenticated && (
                      <div className="flex items-center gap-2 font-sans">
                        <button
                          type="button"
                          onClick={() => openEdit(item)}
                          className="text-life hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" /> 编辑
                        </button>
                        {confirmDeleteId === item.id ? (
                          <button
                            type="button"
                            onClick={() => handleDelete(item)}
                            className="px-2 py-0.5 rounded bg-explore text-white font-semibold cursor-pointer"
                          >
                            确认删除
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(item.id)}
                            className="text-muted hover:text-explore inline-flex items-center gap-0.5 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" /> 删除
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </m.article>
            );
          })}
        </section>
      )}
    </m.div>
  );
}
