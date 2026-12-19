import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useReducedMotion } from 'motion/react';
import { m } from 'motion/react';
import { Clock, Film, Pause, Play } from 'lucide-react';
import { api } from '@/lib/api';
import { buildContinuousHeatmap, getTodayParts } from '@/lib/date';
import { PAGE_TRANSITION } from '@/lib/motion';
import { STATION_MAP } from '@/config/site';
import { InteractiveCalendar } from '@/components/calendar/InteractiveCalendar';
import type { PublicTimelineResponse } from '@/types/api';

/**
 * 日历与时间轴（/timeline）v2
 * - 自动按东八区定位今天，零硬编码日期
 * - 连续对齐周一~周日的 52 周全年更新脉搏热力图（点任意格自动切到对应年月与当天）
 * - 共用交互月历（支持点格标注/贴纸/倒计时/公私双层视图/往年今日/本月回望）
 * - 精选时间胶片放映室（防越界、页面切后台自动暂停、尊重减弱动画）
 */
export default function TimelinePage() {
  const prefersReduced = useReducedMotion();
  const today = useMemo(() => getTodayParts(), []);

  const [year, setYear] = useState(today.year);
  const [month, setMonth] = useState(today.month);
  const [selectedDate, setSelectedDate] = useState(today.iso);
  const [data, setData] = useState<PublicTimelineResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [reloadNonce, setReloadNonce] = useState(0);

  const [frameIdx, setFrameIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [hovered, setHovered] = useState(false);

  const triggerReload = useCallback(() => setReloadNonce((n) => n + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    setErrorMsg('');
    api
      .getTimeline(year, month, selectedDate, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) {
          setData(res);
          setFrameIdx((idx) => (res.filmstrip.length > 0 ? Math.min(idx, res.filmstrip.length - 1) : 0));
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setErrorMsg(err instanceof Error ? err.message : '加载时间轴失败');
        }
      });
    return () => controller.abort();
  }, [year, month, selectedDate, reloadNonce]);

  const frames = data?.filmstrip ?? [];
  const safeFrameIdx = frames.length > 0 ? frameIdx % frames.length : 0;
  const activeFrame = frames[safeFrameIdx];

  useEffect(() => {
    if (!playing || hovered || prefersReduced || frames.length <= 1) return;
    const t = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        setFrameIdx((idx) => (idx + 1) % frames.length);
      }
    }, 5200);
    return () => window.clearInterval(t);
  }, [playing, hovered, prefersReduced, frames.length]);

  // 严格连续 52 周（周一至周日对齐）全年热力图，桌面端铺满卡片、移动端平滑横向滚动
  const continuousHeat = useMemo(() => {
    const anchor = year === today.year ? today.iso : `${year}-12-31`;
    return buildContinuousHeatmap(data?.heatmap ?? [], anchor, 52);
  }, [data?.heatmap, year, today.year, today.iso]);

  const handleChangeMonth = (nextY: number, nextM: number, nextSelected?: string) => {
    setYear(nextY);
    setMonth(nextM);
    if (nextSelected) setSelectedDate(nextSelected);
  };

  return (
    <m.div {...PAGE_TRANSITION} className="space-y-6">
      <header className="space-y-1">
        <span className="text-xs font-mono text-life inline-flex items-center gap-1.5">
          <Clock className="w-3.5 h-3.5" /> CALENDAR &amp; TIMELINE · 互动日历与时间轴
        </span>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink">
          点开任意一天，记录生活与重要节点
        </h1>
        <p className="text-sm text-muted">
          自动汇聚每日摄影、笔记与随笔；登录后可切换到「我的日程」，直接给任意日期写事件、贴图标与设倒计时。
        </p>
      </header>

      {errorMsg && (
        <div className="rounded-2xl bg-explore-soft border border-explore/30 px-4 py-3 text-xs text-explore flex items-center justify-between">
          <span>{errorMsg}</span>
          <button type="button" onClick={triggerReload} className="font-semibold underline cursor-pointer">
            重试
          </button>
        </div>
      )}

      {/* 1. 核心互动月历 + 当天标注/回望/倒计时 */}
      <InteractiveCalendar
        year={year}
        month={month}
        selectedDate={selectedDate}
        timeline={data}
        defaultMode="public"
        onChangeMonth={handleChangeMonth}
        onSelectDate={setSelectedDate}
        onDataMutated={triggerReload}
      />

      {/* 2. 连续 52 周全年更新脉搏热力图（点任意格联动跨月跳转） */}
      <section className="glass-card rounded-3xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-ink">{year} 年更新脉搏（近 52 周 · 点任意格直达当天）</span>
          <span className="font-mono text-muted">少 ▢ ▣ ▩ ■ 多</span>
        </div>
        <div className="overflow-x-auto pb-1">
          <div className="grid grid-flow-col grid-rows-7 gap-1.5 w-max">
            {continuousHeat.map((cell) => {
              const bg =
                cell.count === 0
                  ? 'bg-surface-subtle border-line/60'
                  : cell.count === 1
                    ? 'bg-life/30 border-life/20'
                    : cell.count === 2
                      ? 'bg-life/65 border-life/40'
                      : 'bg-life border-life';
              const isSelected = cell.date === selectedDate;
              return (
                <button
                  key={cell.date}
                  type="button"
                  onClick={() => {
                    const [yy, mm] = cell.date.split('-').map(Number);
                    setYear(yy);
                    setMonth(mm);
                    setSelectedDate(cell.date);
                  }}
                  title={`${cell.date}：${cell.count} 条公开记录`}
                  className={`w-3.5 h-3.5 rounded-[4px] border transition-transform hover:scale-125 cursor-pointer ${bg} ${
                    isSelected ? 'ring-2 ring-explore ring-offset-1' : ''
                  }`}
                />
              );
            })}
          </div>
        </div>
      </section>

      {/* 3. 精选时间胶片放映室 */}
      {activeFrame && (
        <section
          className="rounded-3xl bg-[#131718] text-[#f2efe6] border border-line overflow-hidden shadow-xl"
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
        >
          <div className="px-5 py-3.5 border-b border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="inline-flex items-center gap-2 font-mono">
              <Film className="w-4 h-4 text-amber-300" />
              <span>
                精选时间胶片 · {safeFrameIdx + 1} / {frames.length}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              disabled={Boolean(prefersReduced)}
              className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {prefersReduced ? '已关闭自动切帧' : playing ? (hovered ? '悬停已暂停' : '暂停放映') : '连续放映'}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 p-5 sm:p-7 items-center">
            <div className="md:col-span-7">
              {activeFrame.image_url ? (
                <div className="aspect-[16/10] rounded-xl overflow-hidden bg-black border border-white/10">
                  <img src={activeFrame.image_url} alt={activeFrame.title} className="w-full h-full object-cover" />
                </div>
              ) : (
                <div className="aspect-[16/10] rounded-xl bg-[#1c2322] border border-dashed border-amber-300/35 p-6 flex flex-col justify-between">
                  <span className="font-mono text-xs text-amber-300/80">TYPOGRAPHIC FRAME · {activeFrame.date}</span>
                  <div className="text-xl sm:text-2xl font-bold leading-snug">{activeFrame.title}</div>
                  <span className="font-mono text-xs text-white/50">
                    SECTION // {STATION_MAP[activeFrame.station_id]?.name ?? activeFrame.station_id}
                  </span>
                </div>
              )}
            </div>

            <div className="md:col-span-5 space-y-4">
              <div className="font-mono text-xs text-amber-300">
                {activeFrame.date} · {STATION_MAP[activeFrame.station_id]?.name ?? ''}
              </div>
              <h3 className="text-xl sm:text-2xl font-bold leading-snug">{activeFrame.title}</h3>
              <p className="text-sm text-white/75 leading-relaxed">{activeFrame.caption}</p>
              {activeFrame.exif_short && (
                <div className="font-mono text-xs text-white/55">{activeFrame.exif_short}</div>
              )}
              <Link
                to={activeFrame.route}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-300 text-[#131718] text-xs font-bold hover:opacity-90"
              >
                打开这一帧详情 →
              </Link>
            </div>
          </div>

          <div className="px-5 py-3.5 bg-black/35 border-t border-white/10 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {frames.map((fr, idx) => (
              <button
                key={fr.id}
                type="button"
                onClick={() => {
                  setPlaying(false);
                  setFrameIdx(idx);
                }}
                className={`p-2 rounded-lg border text-left transition-colors cursor-pointer ${
                  idx === safeFrameIdx
                    ? 'border-amber-300 bg-white/10 text-amber-200'
                    : 'border-white/10 text-white/65 hover:border-white/30'
                }`}
              >
                <div className="font-mono text-[11px]">{fr.date}</div>
                <div className="text-xs font-medium truncate mt-0.5">{fr.title}</div>
              </button>
            ))}
          </div>
        </section>
      )}
    </m.div>
  );
}
