import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { AnimatePresence, m, useDragControls, useReducedMotion } from 'motion/react';
import {
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  Flag,
  History,
  Lock,
  Pencil,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '@/lib/api';
import { diffCalendarDays, formatCountdownLabel, getTodayIso } from '@/lib/date';
import { SPRING_SNAPPY } from '@/lib/motion';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/components/common/ToastProvider';
import { CalendarQuickEditor } from './CalendarQuickEditor';
import {
  CALENDAR_KIND_MAP,
  CalendarSticker,
  getColorMeta,
} from './calendarMeta';
import type {
  CalendarColorKey,
  CalendarIconKey,
  OwnerCalendarItem,
  PublicTimelineResponse,
  TimelineDayEvent,
} from '@/types/api';

interface InteractiveCalendarProps {
  year: number;
  month: number;
  selectedDate: string;
  timeline: PublicTimelineResponse | null;
  defaultMode?: 'public' | 'owner';
  onChangeMonth: (year: number, month: number, nextSelected?: string) => void;
  onSelectDate: (iso: string) => void;
  onDataMutated?: () => void;
}

function projectOwnerDate(item: OwnerCalendarItem, targetYear: number): string {
  const base = item.plan_date.slice(0, 10);
  if (item.repeat_rule !== 'yearly') return base;
  if (targetYear < Number(base.slice(0, 4))) return base;
  const mm = Number(base.slice(5, 7));
  const dd = Number(base.slice(8, 10));
  const leap = (targetYear % 4 === 0 && targetYear % 100 !== 0) || targetYear % 400 === 0;
  const safeDay = mm === 2 && dd === 29 && !leap ? 28 : dd;
  return `${targetYear}-${String(mm).padStart(2, '0')}-${String(safeDay).padStart(2, '0')}`;
}

/**
 * 统一交互式个人日历（公开时间轴 /timeline 与站主书桌 /desk/calendar 共享）
 * - 支持登录态下同页切换「公开足迹 | 我的日程」双层视图
 * - 共享 layoutId 选中日期滑块 + 轻量翻月过渡 + 贴纸落印微弹 + 移动端可下拉物理抽屉
 */
export function InteractiveCalendar({
  year,
  month,
  selectedDate,
  timeline,
  defaultMode = 'public',
  onChangeMonth,
  onSelectDate,
  onDataMutated,
}: InteractiveCalendarProps) {
  const prefersReduced = useReducedMotion();
  const dragControls = useDragControls();
  const { authenticated } = useAuth();
  const { toast } = useToast();

  const [viewMode, setViewMode] = useState<'public' | 'owner'>(
    authenticated ? defaultMode : 'public',
  );
  const [ownerItems, setOwnerItems] = useState<OwnerCalendarItem[]>([]);
  const [editingItem, setEditingItem] = useState<OwnerCalendarItem | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [monthDir, setMonthDir] = useState<1 | -1>(1);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);

  const todayIso = getTodayIso();

  useEffect(() => {
    if (!authenticated) {
      setViewMode('public');
      setOwnerItems([]);
      setEditingItem(null);
    }
  }, [authenticated]);

  const fetchOwnerCalendar = () => {
    if (!authenticated) return;
    api
      .getOwnerCalendar()
      .then(setOwnerItems)
      .catch(() => {});
  };

  useEffect(() => {
    if (authenticated) fetchOwnerCalendar();
  }, [authenticated]);

  const shiftMonth = (delta: 1 | -1) => {
    setEditingItem(null);
    setMonthDir(delta);
    let mNext = month + delta;
    let yNext = year;
    if (mNext < 1) {
      mNext = 12;
      yNext -= 1;
    } else if (mNext > 12) {
      mNext = 1;
      yNext += 1;
    }
    const preferredDay = `${yNext}-${String(mNext).padStart(2, '0')}-01`;
    onChangeMonth(yNext, mNext, preferredDay);
  };

  const jumpToday = () => {
    setEditingItem(null);
    const [y, mVal] = todayIso.split('-').map(Number);
    onChangeMonth(y, mVal, todayIso);
  };

  const daysInMonth = new Date(year, month, 0).getDate();
  const firstWeekday = (new Date(year, month - 1, 1).getDay() + 6) % 7;

  // 按天聚合站主日程（含计划日与未完成截止日）
  const ownerByDay = useMemo(() => {
    const map: Record<string, { items: OwnerCalendarItem[]; hasDue: boolean }> = {};
    if (!authenticated || viewMode !== 'owner') return map;
    for (const item of ownerItems) {
      const pDate = projectOwnerDate(item, year);
      if (Number(pDate.slice(0, 4)) === year && Number(pDate.slice(5, 7)) === month) {
        if (!map[pDate]) map[pDate] = { items: [], hasDue: false };
        map[pDate].items.push(item);
      }
      if (item.due_date) {
        const dDate = item.due_date.slice(0, 10);
        if (Number(dDate.slice(0, 4)) === year && Number(dDate.slice(5, 7)) === month) {
          if (!map[dDate]) map[dDate] = { items: [], hasDue: false };
          if (!item.is_done) map[dDate].hasDue = true;
          if (!map[dDate].items.some((x) => x.id === item.id)) {
            map[dDate].items.push(item);
          }
        }
      }
    }
    return map;
  }, [authenticated, viewMode, ownerItems, year, month]);

  const publicEventsForDay: TimelineDayEvent[] = timeline?.month_days[selectedDate] ?? [];
  const ownerItemsForDay = ownerByDay[selectedDate]?.items ?? [];

  // 本月公开记录汇总（用于「本月回望」轻卡片）
  const monthStats = useMemo(() => {
    const all = Object.values(timeline?.month_days ?? {}).flat();
    return {
      total: all.length,
      photos: all.filter((e) => e.kind === 'photo').length,
      entries: all.filter((e) => e.kind === 'entry').length,
      milestones: all.filter((e) => e.kind === 'milestone' || e.kind === 'anniversary').length,
    };
  }, [timeline]);

  const handleToggleDone = async (item: OwnerCalendarItem) => {
    const nextDone = !item.is_done;
    try {
      await api.toggleOwnerCalendarDone(item.id, nextDone);
      fetchOwnerCalendar();
      onDataMutated?.();
      toast({
        tone: 'success',
        message: nextDone ? `已完成「${item.title}」` : `已恢复「${item.title}」`,
        actionLabel: '撤销',
        onAction: () => {
          api.toggleOwnerCalendarDone(item.id, !nextDone).then(() => {
            fetchOwnerCalendar();
            onDataMutated?.();
          });
        },
      });
    } catch (err) {
      toast({ tone: 'error', message: err instanceof Error ? err.message : '更新状态失败' });
    }
  };

  const handlePromote = async (item: OwnerCalendarItem) => {
    try {
      const draft = await api.promoteCalendarToDraft(item.id, 'til');
      fetchOwnerCalendar();
      onDataMutated?.();
      toast({ tone: 'success', message: `已沉淀为笔记草稿「${draft.title}」（重复点击幂等防重）` });
    } catch (err) {
      toast({ tone: 'error', message: err instanceof Error ? err.message : '沉淀草稿失败' });
    }
  };

  const handleDelete = async (item: OwnerCalendarItem) => {
    try {
      await api.deleteOwnerCalendarItem(item.id);
      setConfirmDeleteId(null);
      if (editingItem?.id === item.id) setEditingItem(null);
      fetchOwnerCalendar();
      onDataMutated?.();
      toast({ tone: 'info', message: `已移除「${item.title}」` });
    } catch (err) {
      toast({ tone: 'error', message: err instanceof Error ? err.message : '删除失败' });
    }
  };

  const dayDiff = diffCalendarDays(todayIso, selectedDate);

  const renderDayPanelBody = () => (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-line">
        <div>
          <h3 className="text-base font-bold font-mono tabular-nums text-ink">{selectedDate}</h3>
          <p className="text-[11px] text-muted mt-0.5">
            {formatCountdownLabel(dayDiff)} ·{' '}
            {viewMode === 'owner'
              ? `${ownerItemsForDay.length} 条安排 · ${publicEventsForDay.length} 条足迹`
              : `${publicEventsForDay.length} 条公开留痕`}
          </p>
        </div>
        {authenticated && (
          <span
            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 ${
              viewMode === 'owner'
                ? 'bg-explore-soft text-explore'
                : 'bg-life-soft text-life'
            }`}
          >
            {viewMode === 'owner' ? <Lock className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
            {viewMode === 'owner' ? '我的日程' : '访客视角'}
          </span>
        )}
      </div>

      {/* 站主模式：按日期+编辑ID隔离表单状态，防切换日期时残留上一条公开设置 */}
      {authenticated && viewMode === 'owner' && (
        <CalendarQuickEditor
          key={`${selectedDate}-${editingItem?.id ?? 'new'}`}
          selectedDate={selectedDate}
          editingItem={editingItem}
          onCancelEdit={() => setEditingItem(null)}
          onSaved={() => {
            fetchOwnerCalendar();
            onDataMutated?.();
          }}
        />
      )}

      {/* 站主当日日程/心情/纪念日列表 */}
      {authenticated && viewMode === 'owner' && ownerItemsForDay.length > 0 && (
        <div className="space-y-2">
          <div className="text-[11px] font-mono text-muted uppercase tracking-wider">我的标注与安排</div>
          {ownerItemsForDay.map((item) => {
            const kindInfo = CALENDAR_KIND_MAP[item.kind];
            const colorMeta = getColorMeta(item.color_key, item.kind);
            const dueLeft = item.due_date ? diffCalendarDays(todayIso, item.due_date.slice(0, 10)) : null;

            return (
              <div
                key={item.id}
                className="rounded-xl border border-line bg-surface-solid/90 p-3 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2 min-w-0">
                    {kindInfo?.checkable ? (
                      <button
                        type="button"
                        onClick={() => handleToggleDone(item)}
                        aria-label={item.is_done ? '取消完成' : '标记完成'}
                        className={`mt-0.5 w-4 h-4 rounded-md border inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                          item.is_done
                            ? 'bg-life border-life text-white'
                            : 'border-muted/50 hover:border-life'
                        }`}
                      >
                        {item.is_done && (
                          <svg viewBox="0 0 12 12" className="w-3 h-3 fill-none stroke-current" strokeWidth="2">
                            <m.path
                              d="M2.5 6.5 L5 9 L9.5 3.5"
                              initial={{ pathLength: 0 }}
                              animate={{ pathLength: 1 }}
                              transition={{ duration: 0.22 }}
                            />
                          </svg>
                        )}
                      </button>
                    ) : (
                      <span
                        className={`mt-0.5 w-5 h-5 rounded-lg border inline-flex items-center justify-center shrink-0 ${colorMeta.pill}`}
                      >
                        {item.icon_key ? (
                          <CalendarSticker iconKey={item.icon_key} className="w-3 h-3" />
                        ) : (
                          <span className={`w-2 h-2 rounded-full ${colorMeta.dot}`} />
                        )}
                      </span>
                    )}

                    <div className="min-w-0">
                      <div
                        className={`text-sm font-bold leading-snug ${
                          item.is_done && kindInfo?.checkable ? 'line-through text-muted' : 'text-ink'
                        }`}
                      >
                        {item.title}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono text-muted mt-0.5">
                        <span className={`px-1.5 py-0.5 rounded border text-[10px] ${colorMeta.pill}`}>
                          {kindInfo?.label ?? item.kind}
                        </span>
                        {dueLeft !== null && !item.is_done && (
                          <span className="text-explore font-semibold">
                            截止：{formatCountdownLabel(dueLeft)}
                          </span>
                        )}
                        {item.repeat_rule === 'yearly' && <span>· 每年</span>}
                        <span>
                          · {item.visibility === 'public' ? `已公开「${item.public_title}」` : '私密'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setEditingItem(item)}
                      aria-label="编辑"
                      className="p-1.5 rounded-lg border border-line text-muted hover:text-ink cursor-pointer"
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                    {confirmDeleteId === item.id ? (
                      <button
                        type="button"
                        onClick={() => handleDelete(item)}
                        className="px-2 py-1 rounded-lg bg-explore text-white text-[11px] font-semibold cursor-pointer"
                      >
                        确认删除
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(item.id)}
                        aria-label="删除"
                        className="p-1.5 rounded-lg border border-line text-muted hover:text-explore cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>

                {item.note && <p className="text-xs text-muted pl-6 leading-relaxed">{item.note}</p>}

                {kindInfo?.checkable && (
                  <div className="pl-6 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handlePromote(item)}
                      className="text-[11px] font-semibold text-life hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      {item.output_entry_id ? (
                        <CheckCircle2 className="w-3 h-3" />
                      ) : (
                        <Sparkles className="w-3 h-3" />
                      )}
                      {item.output_entry_id ? '已沉淀为笔记草稿' : '完成并沉淀为草稿'}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* 当日网站自动收集的公开记录（摄影 / 笔记 / 随笔 / 公开节点） */}
      <div className="space-y-2">
        <div className="text-[11px] font-mono text-muted uppercase tracking-wider">这一天的公开足迹</div>
        {publicEventsForDay.length === 0 ? (
          <div className="rounded-xl border border-dashed border-line py-8 text-center text-xs text-muted">
            这一天暂无公开留痕，也许只是安静地过了一天。
          </div>
        ) : (
          <div className="space-y-2">
            {publicEventsForDay.map((ev, idx) => {
              const colorMeta = getColorMeta(ev.color_key);
              return (
                <Link
                  key={`${ev.route}-${idx}`}
                  to={ev.route}
                  className="block rounded-xl border border-line bg-surface-solid/85 hover:border-life p-3 transition-colors space-y-1"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span
                      className={`px-2 py-0.5 rounded-full font-semibold inline-flex items-center gap-1 border ${
                        ev.color_key
                          ? colorMeta.pill
                          : ev.kind === 'photo'
                            ? 'bg-explore-soft text-explore border-explore/25'
                            : 'bg-life-soft text-life border-life/25'
                      }`}
                    >
                      {ev.icon_key && <CalendarSticker iconKey={ev.icon_key} className="w-3 h-3" />}
                      {ev.badge || ev.kind}
                    </span>
                    <span className="text-muted">查看 →</span>
                  </div>
                  <div className="text-sm font-bold text-ink">{ev.title}</div>
                  {ev.summary && <div className="text-xs text-muted line-clamp-2">{ev.summary}</div>}
                </Link>
              );
            })}
          </div>
        )}
      </div>

      {/* 往年今日（有历史同日记录时优雅浮现） */}
      {timeline && timeline.on_this_day.length > 0 && (
        <div className="pt-3 border-t border-dashed border-line space-y-2">
          <div className="text-[11px] font-mono text-explore font-semibold inline-flex items-center gap-1">
            <History className="w-3.5 h-3.5" /> 往年今日
          </div>
          {timeline.on_this_day.map((old, i) => (
            <Link
              key={i}
              to={old.route}
              className="flex items-center gap-3 rounded-xl border border-line bg-surface-subtle/60 hover:border-life p-2.5 transition-colors text-xs"
            >
              {old.thumb_url && (
                <img src={old.thumb_url} alt={old.title} className="w-11 h-11 rounded-lg object-cover shrink-0" />
              )}
              <div className="min-w-0">
                <div className="font-mono text-[10px] text-explore">{old.year} 年的今天</div>
                <div className="font-bold text-ink truncate">{old.title}</div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-5">
      {/* 公开倒计时 + 本月回望轻量概览条 */}
      {((timeline?.upcoming.length ?? 0) > 0 || monthStats.total > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
          {/* 重点倒计时 */}
          {(timeline?.upcoming.length ?? 0) > 0 && (
            <div className="md:col-span-7 glass-card rounded-2xl p-4 space-y-2.5">
              <div className="text-[11px] font-mono text-explore font-semibold inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" /> UPCOMING · 期待倒计时
              </div>
              <div className="flex flex-wrap gap-2">
                {timeline!.upcoming.slice(0, 3).map((u) => {
                  const cm = getColorMeta(u.color_key);
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => {
                        const [yy, mm] = u.date.split('-').map(Number);
                        onChangeMonth(yy, mm, u.date);
                      }}
                      className="rounded-xl border border-line bg-surface-solid/90 hover:border-life px-3 py-2 text-left flex items-center gap-2.5 cursor-pointer transition-colors"
                    >
                      <span className={`w-7 h-7 rounded-lg border inline-flex items-center justify-center ${cm.pill}`}>
                        <CalendarSticker iconKey={u.icon_key || 'star'} className="w-3.5 h-3.5" />
                      </span>
                      <div>
                        <div className="text-xs font-bold text-ink">{u.title}</div>
                        <div className="text-[11px] font-mono text-muted tabular-nums">
                          {u.date} · <strong className="text-explore">{formatCountdownLabel(u.days_left)}</strong>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 本月回望 */}
          <div
            className={`${
              (timeline?.upcoming.length ?? 0) > 0 ? 'md:col-span-5' : 'md:col-span-12'
            } glass-card rounded-2xl p-4 flex flex-col justify-between gap-2`}
          >
            <div className="text-[11px] font-mono text-life font-semibold">
              MONTHLY RECAP · {year} 年 {month} 月回望
            </div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-surface-subtle/80 py-2">
                <div className="text-base font-bold font-mono text-ink tabular-nums">{monthStats.entries}</div>
                <div className="text-[11px] text-muted">文章 / TIL</div>
              </div>
              <div className="rounded-xl bg-surface-subtle/80 py-2">
                <div className="text-base font-bold font-mono text-explore tabular-nums">{monthStats.photos}</div>
                <div className="text-[11px] text-muted">光影切片</div>
              </div>
              <div className="rounded-xl bg-surface-subtle/80 py-2">
                <div className="text-base font-bold font-mono text-life tabular-nums">{monthStats.milestones}</div>
                <div className="text-[11px] text-muted">节点纪念</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 主体：左 7 列互动月历 + 右 5 列当天标注与详情面板 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 glass-card rounded-3xl p-4 sm:p-6 space-y-4">
          {/* 顶部月历控制栏 */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              <h2 className="text-base sm:text-lg font-bold text-ink inline-flex items-center gap-2">
                <CalendarDays className="w-4 h-4 text-life" />
                <span className="font-mono tabular-nums">
                  {year} 年 {month} 月
                </span>
              </h2>
              <button
                type="button"
                onClick={jumpToday}
                className="px-2.5 py-1 rounded-lg border border-line bg-surface-subtle hover:bg-surface-solid text-xs font-medium text-ink cursor-pointer"
              >
                今天
              </button>
            </div>

            <div className="flex items-center gap-2">
              {/* 登录后切换「公开足迹 | 我的日程」 */}
              {authenticated && (
                <div className="inline-flex rounded-xl border border-line bg-surface-subtle p-0.5 text-xs">
                  {(
                    [
                      ['public', '公开足迹'],
                      ['owner', '我的日程'],
                    ] as const
                  ).map(([mode, label]) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setViewMode(mode)}
                      className="relative px-2.5 py-1 rounded-lg font-medium cursor-pointer"
                    >
                      {viewMode === mode && (
                        <m.span
                          layoutId="calendar-layer-pill"
                          transition={SPRING_SNAPPY}
                          className="absolute inset-0 rounded-lg bg-surface-solid shadow-xs"
                        />
                      )}
                      <span className={`relative z-10 ${viewMode === mode ? 'text-ink font-semibold' : 'text-muted'}`}>
                        {label}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => shiftMonth(-1)}
                  aria-label="上个月"
                  className="min-w-[34px] min-h-[34px] rounded-xl border border-line bg-surface-solid inline-flex items-center justify-center text-muted hover:text-ink cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => shiftMonth(1)}
                  aria-label="下个月"
                  className="min-w-[34px] min-h-[34px] rounded-xl border border-line bg-surface-solid inline-flex items-center justify-center text-muted hover:text-ink cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* 星期表头 */}
          <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-medium text-muted">
            {['一', '二', '三', '四', '五', '六', '日'].map((d) => (
              <span key={d} className="py-1">
                {d}
              </span>
            ))}
          </div>

          {/* 带轻量推拉过渡的月历网格 */}
          <AnimatePresence mode="wait" initial={false}>
            <m.div
              key={`${year}-${month}`}
              initial={prefersReduced ? false : { opacity: 0, x: monthDir * 14 }}
              animate={{ opacity: 1, x: 0 }}
              exit={prefersReduced ? undefined : { opacity: 0, x: -monthDir * 14 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              className="grid grid-cols-7 gap-1.5"
            >
              {Array.from({ length: firstWeekday }).map((_, i) => (
                <span key={`pad-${i}`} className="min-h-[54px]" />
              ))}
              {Array.from({ length: daysInMonth }, (_, i) => {
                const day = i + 1;
                const iso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                const pubEvs = timeline?.month_days[iso] ?? [];
                const ownDay = ownerByDay[iso];
                const ownEvs = ownDay?.items ?? [];
                const isToday = iso === todayIso;
                const selected = iso === selectedDate;

                // 代表性小贴纸（站主日程优先，其次公开纪念日/节点/摄影）
                const stickerIcon: CalendarIconKey | undefined =
                  ownEvs.find((o) => o.icon_key)?.icon_key ||
                  pubEvs.find((p) => p.icon_key)?.icon_key;
                const stickerColor: CalendarColorKey | undefined =
                  ownEvs.find((o) => o.color_key)?.color_key ||
                  pubEvs.find((p) => p.color_key)?.color_key;

                const totalCount = pubEvs.length + (viewMode === 'owner' ? ownEvs.length : 0);
                const hoverSummary = [
                  ...ownEvs.map((o) => o.title),
                  ...pubEvs.map((p) => p.title),
                ]
                  .slice(0, 2)
                  .join(' · ');

                return (
                  <button
                    key={iso}
                    type="button"
                    title={hoverSummary || `${iso}（点击查看或标注）`}
                    onClick={() => {
                      onSelectDate(iso);
                      setEditingItem(null);
                      if (window.innerWidth < 1024) setMobileSheetOpen(true);
                    }}
                    className={`relative min-h-[56px] sm:min-h-[62px] rounded-2xl border p-1.5 flex flex-col items-center justify-between transition-colors cursor-pointer ${
                      selected
                        ? 'border-ink dark:border-teal-400/60 text-canvas dark:text-teal-100 font-bold'
                        : isToday
                          ? 'border-life ring-1 ring-life/40 bg-life-soft/45 text-ink font-bold'
                          : totalCount > 0
                            ? 'border-line bg-surface-solid/90 text-ink hover:border-life'
                            : 'border-line/50 bg-surface-solid/45 text-muted hover:text-ink hover:border-line'
                    }`}
                  >
                    {/* 共享元素选中日期滑块 */}
                    {selected && (
                      <m.span
                        layoutId="calendar-selected-day"
                        transition={SPRING_SNAPPY}
                        className="absolute inset-0 rounded-2xl bg-ink dark:bg-teal-500/22 dark:ring-1 dark:ring-teal-400/55 shadow-md"
                      />
                    )}

                    {/* 顶部：日期数字 + 右上角极简贴纸 */}
                    <div className="relative z-10 w-full flex items-start justify-between px-0.5">
                      <span className="font-mono text-xs tabular-nums">{day}</span>
                      {stickerIcon && (
                        <m.span
                          key={`${iso}-${stickerIcon}`}
                          initial={prefersReduced ? false : { scale: 0.72, rotate: -6 }}
                          animate={{ scale: 1, rotate: 0 }}
                          transition={SPRING_SNAPPY}
                          className={
                            selected
                              ? 'text-amber-300'
                              : stickerColor
                                ? getColorMeta(stickerColor).pill.split(' ')[1]
                                : 'text-life'
                          }
                        >
                          <CalendarSticker iconKey={stickerIcon} className="w-3 h-3" />
                        </m.span>
                      )}
                    </div>

                    {/* 底部：最多 3 个分类色点 + DDL 小旗 / +N */}
                    <div className="relative z-10 flex items-center gap-0.5">
                      {ownDay?.hasDue && (
                        <Flag className={`w-2.5 h-2.5 ${selected ? 'text-amber-300' : 'text-explore'}`} />
                      )}
                      {pubEvs.slice(0, 2).map((ev, idx) => (
                        <span
                          key={`p-${idx}`}
                          className={`w-1.5 h-1.5 rounded-full ${
                            selected
                              ? 'bg-amber-300'
                              : ev.kind === 'photo'
                                ? 'bg-explore'
                                : 'bg-life'
                          }`}
                        />
                      ))}
                      {viewMode === 'owner' &&
                        ownEvs.slice(0, 2).map((o) => (
                          <span
                            key={`o-${o.id}`}
                            className={`w-1.5 h-1.5 rounded-full ${
                              selected ? 'bg-emerald-300' : getColorMeta(o.color_key, o.kind).dot
                            }`}
                          />
                        ))}
                      {totalCount > 3 && (
                        <span className={`text-[9px] font-mono leading-none ${selected ? 'text-canvas/80 dark:text-teal-200/80' : 'text-muted'}`}>
                          +{totalCount - 3}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </m.div>
          </AnimatePresence>

          <div className="pt-2 border-t border-dashed border-line flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-life" /> 文章/节点
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-explore" /> 摄影光影
              </span>
              {authenticated && viewMode === 'owner' && (
                <span className="inline-flex items-center gap-1">
                  <Flag className="w-3 h-3 text-explore" /> 待办截止日
                </span>
              )}
            </div>
            <span>
              {authenticated
                ? viewMode === 'owner'
                  ? '点任意日期即可直接写事件与贴纸'
                  : '切到「我的日程」即可直接标注'
                : '点任意日期查看当天留痕'}
            </span>
          </div>
        </div>

        {/* 桌面端右侧常驻当天详情与标注面板 */}
        <div className="hidden lg:block lg:col-span-5 glass-card rounded-3xl p-5 sm:p-6">
          {renderDayPanelBody()}
        </div>
      </div>

      {/* 移动端：通过 Portal 挂载至 document.body，物理可拖拽下拉关闭的底部日期抽屉 */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {mobileSheetOpen && (
              <div
                className="lg:hidden fixed inset-0 z-50 bg-black/35 backdrop-blur-xs flex items-end"
                onClick={() => setMobileSheetOpen(false)}
              >
                <m.div
                  initial={{ y: '100%' }}
                  animate={{ y: 0 }}
                  exit={{ y: '100%' }}
                  transition={SPRING_SNAPPY}
                  drag={prefersReduced ? false : 'y'}
                  dragControls={dragControls}
                  dragListener={false}
                  dragConstraints={{ top: 0 }}
                  dragElastic={0.2}
                  onDragEnd={(_, info) => {
                    if (info.offset.y > 100 || info.velocity.y > 480) {
                      setMobileSheetOpen(false);
                    }
                  }}
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-h-[82vh] flex flex-col rounded-t-3xl bg-surface-solid border-t border-line shadow-2xl overflow-hidden"
                >
                  {/* 仅顶部手柄栏响应拖拽下拉关闭，下方内容区保留原生纵向平滑滚动 */}
                  <div
                    onPointerDown={(e) => {
                      if (!prefersReduced) dragControls.start(e);
                    }}
                    className="touch-none flex items-center justify-between px-5 pt-4 pb-2 shrink-0 cursor-grab active:cursor-grabbing"
                  >
                    <div className="w-10 h-1.5 rounded-full bg-line mx-auto" />
                    <button
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={() => setMobileSheetOpen(false)}
                      aria-label="收起日期面板"
                      className="p-1.5 rounded-lg text-muted hover:text-ink cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="flex-1 overflow-y-auto px-5 pb-5">
                    {renderDayPanelBody()}
                  </div>
                </m.div>
              </div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </div>
  );
}
