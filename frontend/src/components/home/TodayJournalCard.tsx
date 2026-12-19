import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { m } from 'motion/react';
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Clock,
  Plus,
  Sparkles,
} from 'lucide-react';
import { api } from '@/lib/api';
import {
  addCalendarDays,
  diffCalendarDays,
  formatCountdownLabel,
  getTodayIso,
  getWeekDays,
} from '@/lib/date';
import { SPRING_SNAPPY } from '@/lib/motion';
import { useAuth } from '@/hooks/useAuth';
import { SpotlightCard } from '@/components/common/SpotlightCard';
import { useToast } from '@/components/common/ToastProvider';
import {
  CALENDAR_KIND_MAP,
  CalendarSticker,
  getColorMeta,
} from '@/components/calendar/calendarMeta';
import type { OwnerCalendarItem, PublicTimelineResponse } from '@/types/api';

interface TodayJournalCardProps {
  timeline: PublicTimelineResponse | null;
  onTimelineChanged?: () => void;
}

/**
 * 首页右侧 5 列：今日手帐（站主态）/ 最近的日子（访客态）
 * - 取代原有不实用的 ROS 避障模拟，成为每天真正愿意打开的鲜活互动卡
 * - 本周 7 天迷你日历条支持共享 layoutId 滑块切日
 * - 登录后：看当天核心事项（可一键打勾或顺延到明天）+ 一行回车随手记 + 最近倒计时
 * - 访客态：点选本周 7 天浏览当天公开光影/随笔/节点 + 最近公开期待倒计时
 */
export function TodayJournalCard({ timeline, onTimelineChanged }: TodayJournalCardProps) {
  const { authenticated } = useAuth();
  const { toast } = useToast();
  const todayIso = getTodayIso();
  const weekDays = useMemo(() => getWeekDays(todayIso), [todayIso]);

  const [activeIso, setActiveIso] = useState(todayIso);
  const [ownerItems, setOwnerItems] = useState<OwnerCalendarItem[]>([]);
  const [quickText, setQuickText] = useState('');
  const [saving, setSaving] = useState(false);

  const loadOwner = () => {
    if (!authenticated) return;
    api
      .getOwnerCalendar()
      .then(setOwnerItems)
      .catch(() => {});
  };

  useEffect(() => {
    if (authenticated) loadOwner();
    else setOwnerItems([]);
  }, [authenticated]);

  const matchesDay = (c: OwnerCalendarItem, dayIso: string) => {
    const base = c.plan_date.slice(0, 10);
    if (base === dayIso) return true;
    if (c.due_date && c.due_date.slice(0, 10) === dayIso) return true;
    if (c.repeat_rule === 'yearly') {
      const targetYear = Number(dayIso.slice(0, 4));
      if (targetYear >= Number(base.slice(0, 4))) {
        const mm = Number(base.slice(5, 7));
        const dd = Number(base.slice(8, 10));
        const leap = (targetYear % 4 === 0 && targetYear % 100 !== 0) || targetYear % 400 === 0;
        const safeDay = mm === 2 && dd === 29 && !leap ? 28 : dd;
        const projected = `${targetYear}-${String(mm).padStart(2, '0')}-${String(safeDay).padStart(2, '0')}`;
        return projected === dayIso;
      }
    }
    return false;
  };

  const ownerForDay = useMemo(
    () =>
      ownerItems
        .filter((c) => matchesDay(c, activeIso))
        .sort((a, b) => Number(a.is_done) - Number(b.is_done) || Number(b.is_pinned) - Number(a.is_pinned)),
    [ownerItems, activeIso],
  );

  const publicForDay = timeline?.month_days[activeIso] ?? [];
  const nearestCountdown = timeline?.upcoming?.[0] ?? null;

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickText.trim() || !authenticated) return;
    setSaving(true);
    try {
      await api.createOwnerCalendarItem({
        title: quickText.trim(),
        kind: 'event',
        plan_date: activeIso,
        visibility: 'private',
        color_key: 'sky',
        icon_key: 'sparkles',
      });
      setQuickText('');
      loadOwner();
      onTimelineChanged?.();
      toast({ tone: 'success', message: `已随手记到 ${activeIso.slice(5)}（仅自己可见）` });
    } catch (err) {
      toast({ tone: 'error', message: err instanceof Error ? err.message : '保存失败' });
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (item: OwnerCalendarItem) => {
    try {
      await api.toggleOwnerCalendarDone(item.id, !item.is_done);
      loadOwner();
      toast({ tone: 'success', message: !item.is_done ? `已完成「${item.title}」` : `已恢复进行中` });
    } catch {
      toast({ tone: 'error', message: '状态更新失败' });
    }
  };

  const handleDeferTomorrow = async (item: OwnerCalendarItem) => {
    const base = item.plan_date.slice(0, 10) > activeIso ? item.plan_date.slice(0, 10) : activeIso;
    const tomorrow = addCalendarDays(base, 1);
    try {
      await api.updateOwnerCalendarItem(item.id, { plan_date: tomorrow });
      loadOwner();
      toast({ tone: 'info', message: `已顺延到 ${tomorrow.slice(5)}` });
    } catch {
      toast({ tone: 'error', message: '顺延失败' });
    }
  };

  return (
    <SpotlightCard className="h-full p-5 sm:p-6 flex flex-col justify-between gap-4">
      <div className="space-y-4">
        {/* 头部 */}
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1.5">
            <span className="block text-[11px] font-mono uppercase tracking-[0.12em] text-explore font-semibold">
              {authenticated ? 'TODAY · 今日手帐' : 'LATELY · 最近的日子'}
            </span>
            <h2 className="text-lg sm:text-[19px] font-bold tracking-tight text-ink leading-snug">
              {authenticated ? '本周节奏与随手记' : '本周足迹与期待'}
            </h2>
          </div>
          <span className="px-2.5 py-1 rounded-xl bg-surface-subtle border border-line font-mono text-xs text-muted tabular-nums">
            {activeIso.slice(5)}
          </span>
        </div>

        {/* 本周 7 天互动小日历条 */}
        <div className="grid grid-cols-7 gap-1 rounded-2xl bg-surface-subtle/80 border border-line/70 p-1.5">
          {weekDays.map((d) => {
            const active = d.iso === activeIso;
            const isToday = d.iso === todayIso;
            const hasPublic = (timeline?.month_days[d.iso]?.length ?? 0) > 0;
            const hasOwner =
              authenticated && ownerItems.some((c) => matchesDay(c, d.iso));
            return (
              <button
                key={d.iso}
                type="button"
                onClick={() => setActiveIso(d.iso)}
                className="relative rounded-xl py-1.5 flex flex-col items-center gap-0.5 cursor-pointer"
              >
                {active && (
                  <m.span
                    layoutId="home-week-day-pill"
                    transition={SPRING_SNAPPY}
                    className="absolute inset-0 rounded-xl bg-ink dark:bg-teal-500/22 dark:ring-1 dark:ring-teal-400/55 shadow-xs"
                  />
                )}
                <span
                  className={`relative z-10 text-[10px] ${
                    active ? 'text-canvas/80 dark:text-teal-200/80' : 'text-muted'
                  }`}
                >
                  {d.weekdayLabel}
                </span>
                <span
                  className={`relative z-10 text-xs font-mono font-bold tabular-nums ${
                    active ? 'text-canvas dark:text-teal-100' : isToday ? 'text-life' : 'text-ink'
                  }`}
                >
                  {d.day}
                </span>
                <span className="relative z-10 flex items-center gap-0.5 h-1.5">
                  {hasOwner && (
                    <span className={`w-1.5 h-1.5 rounded-full ${active ? 'bg-emerald-300' : 'bg-explore'}`} />
                  )}
                  {hasPublic && (
                    <span className={`w-1.5 h-1.5 rounded-full ${active ? 'bg-amber-300' : 'bg-life'}`} />
                  )}
                </span>
              </button>
            );
          })}
        </div>

        {/* 当日内容区 */}
        {authenticated ? (
          <div className="space-y-2.5">
            {ownerForDay.length > 0 ? (
              ownerForDay.slice(0, 2).map((item) => {
                const checkable = CALENDAR_KIND_MAP[item.kind]?.checkable;
                const cm = getColorMeta(item.color_key, item.kind);
                return (
                  <div
                    key={item.id}
                    className="rounded-xl border border-line/80 bg-surface-solid/85 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {checkable ? (
                        <input
                          type="checkbox"
                          checked={item.is_done}
                          onChange={() => handleToggle(item)}
                          className="accent-life w-3.5 h-3.5 shrink-0 cursor-pointer"
                        />
                      ) : (
                        <span className={`w-2 h-2 rounded-full shrink-0 ${cm.dot}`} />
                      )}
                      <span
                        className={`truncate font-medium ${
                          item.is_done && checkable ? 'line-through text-muted' : 'text-ink'
                        }`}
                      >
                        {item.title}
                      </span>
                    </div>
                    {checkable && !item.is_done && (
                      <button
                        type="button"
                        onClick={() => handleDeferTomorrow(item)}
                        className="shrink-0 text-[10px] text-muted hover:text-life inline-flex items-center gap-0.5 cursor-pointer"
                        title="顺延到明天"
                      >
                        明天 <ArrowRight className="w-2.5 h-2.5" />
                      </button>
                    )}
                  </div>
                );
              })
            ) : (
              <div className="rounded-xl border border-dashed border-line px-3 py-2.5 text-xs text-muted">
                {activeIso === todayIso ? '今天还没有写下安排，下面可以直接随手记一句。' : `${activeIso.slice(5)} 暂无个人标注。`}
              </div>
            )}

            {/* 站主极速一行回车记事 */}
            <form onSubmit={handleQuickAdd} className="flex items-center gap-1.5">
              <input
                value={quickText}
                onChange={(e) => setQuickText(e.target.value)}
                placeholder="随手记一句今天的事，回车即存..."
                className="flex-1 min-w-0 rounded-xl border border-line bg-surface-solid px-3 py-2 text-xs text-ink placeholder:text-muted outline-none focus:border-life"
              />
              <button
                type="submit"
                disabled={saving || !quickText.trim()}
                aria-label="快速保存"
                className="min-h-[34px] px-2.5 rounded-xl bg-gradient-to-r from-life to-sky-600 dark:from-teal-500/85 dark:to-cyan-600/85 text-white text-xs font-semibold inline-flex items-center justify-center cursor-pointer disabled:opacity-45 hover:brightness-105 transition-all"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        ) : (
          <div className="space-y-2">
            {publicForDay.length > 0 ? (
              publicForDay.slice(0, 2).map((ev, idx) => (
                <Link
                  key={idx}
                  to={ev.route}
                  className="flex items-center justify-between gap-2 rounded-xl border border-line/80 bg-surface-solid/85 hover:border-life px-3 py-2.5 text-xs transition-colors"
                >
                  <span className="truncate font-semibold text-ink">{ev.title}</span>
                  <span className="shrink-0 font-mono text-[10px] px-1.5 py-0.5 rounded bg-life-soft text-life">
                    {ev.badge || ev.kind}
                  </span>
                </Link>
              ))
            ) : (
              <div className="rounded-xl border border-dashed border-line px-3 py-3 text-xs text-muted flex items-center gap-2">
                <Sparkles className="w-3.5 h-3.5 text-life shrink-0" />
                <span>{activeIso.slice(5)} 还没有公开留痕，点上面带圆点的日期看看吧。</span>
              </div>
            )}
          </div>
        )}

        {/* 最近期待倒计时条 */}
        {nearestCountdown && (
          <div className="rounded-xl bg-explore-soft/55 border border-explore/25 px-3 py-2 flex items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-medium text-ink truncate">
              <CalendarSticker iconKey={nearestCountdown.icon_key || 'star'} className="w-3.5 h-3.5 text-explore shrink-0" />
              <span className="truncate">{nearestCountdown.title}</span>
            </span>
            <span className="font-mono font-bold text-explore shrink-0 tabular-nums inline-flex items-center gap-1">
              <Clock className="w-3 h-3" />
              {formatCountdownLabel(diffCalendarDays(todayIso, nearestCountdown.date))}
            </span>
          </div>
        )}
      </div>

      {/* 底部入口 */}
      <div className="pt-3 ticket-divider flex items-center justify-between text-xs">
        <span className="text-muted inline-flex items-center gap-1">
          <CalendarDays className="w-3.5 h-3.5 text-life" />
          支持点击日期格标注与贴纸
        </span>
        <Link
          to="/timeline"
          className="font-semibold text-life hover:underline inline-flex items-center gap-0.5"
        >
          完整日历 <ArrowUpRight className="w-3.5 h-3.5" />
        </Link>
      </div>
    </SpotlightCard>
  );
}
