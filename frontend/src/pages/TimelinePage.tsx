import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useReducedMotion } from 'motion/react';
import { m } from 'motion/react';
import { CalendarDays, Clock, Film, Pause, Play, ChevronLeft, ChevronRight } from 'lucide-react';
import { api } from '@/lib/api';
import { PAGE_TRANSITION } from '@/lib/motion';
import { STATION_MAP } from '@/config/site';
import type { PublicTimelineResponse } from '@/types/api';

/**
 * 钟楼 · 时间轴（/timeline）
 * - 年度更新脉搏热力图
 * - 交互式公开月历（同日多条记录完整聚合列出，按色点区分类型）
 * - 精选时间胶片放映区（摄影高光 + 无图车票帧混排，带进度条、悬停暂停、尊重减弱动画）
 */
export default function TimelinePage() {
  const prefersReduced = useReducedMotion();
  const [year, setYear] = useState(2026);
  const [month, setMonth] = useState(12);
  const [data, setData] = useState<PublicTimelineResponse | null>(null);
  const [selectedDate, setSelectedDate] = useState('2026-12-18');
  const [frameIdx, setFrameIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    api.getTimeline(year, month).then(setData);
  }, [year, month]);

  const frames = data?.filmstrip ?? [];

  useEffect(() => {
    if (!playing || hovered || prefersReduced || frames.length <= 1) return;
    const t = setInterval(() => {
      setFrameIdx((idx) => (idx + 1) % frames.length);
    }, 5200);
    return () => clearInterval(t);
  }, [playing, hovered, prefersReduced, frames.length]);

  const daysInMonth = new Date(year, month, 0).getDate();
  const firstWeekday = (new Date(year, month - 1, 1).getDay() + 6) % 7; // 周一 = 0
  const selectedEvents = data?.month_days[selectedDate] ?? [];
  const activeFrame = frames[frameIdx];

  const shiftMonth = (delta: number) => {
    let mNext = month + delta;
    let yNext = year;
    if (mNext < 1) {
      mNext = 12;
      yNext -= 1;
    } else if (mNext > 12) {
      mNext = 1;
      yNext += 1;
    }
    setYear(yNext);
    setMonth(mNext);
  };

  return (
    <m.div {...PAGE_TRANSITION} className="space-y-7">
      <header>
        <span className="text-xs font-mono text-life inline-flex items-center gap-1.5">
          <Clock className="w-3.5 h-3.5" /> TIMELINE · 日历与时间轴
        </span>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink mt-1">
          公开日历、更新脉搏与精选胶片
        </h1>
        <p className="text-sm text-muted mt-1">
          把记录密度、重要公开节点和最值得回望的几帧光影收在同一条时间轴里。
        </p>
      </header>

      {/* 1. 年度脉搏热力图 */}
      <section className="glass-card rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-ink">近半年公开更新脉搏</span>
          <span className="font-mono text-muted">少 ▢ ▣ ▩ ■ 多</span>
        </div>
        <div className="overflow-x-auto pb-1">
          <div className="grid grid-flow-col grid-rows-7 gap-1.5 w-max">
            {(data?.heatmap ?? []).map((cell) => {
              const bg =
                cell.count === 0
                  ? 'bg-surface-subtle border-line/60'
                  : cell.count === 1
                    ? 'bg-life/30 border-life/20'
                    : cell.count === 2
                      ? 'bg-life/65 border-life/40'
                      : 'bg-life border-life';
              return (
                <button
                  key={cell.date}
                  type="button"
                  onClick={() => setSelectedDate(cell.date)}
                  title={`${cell.date}：${cell.count} 条公开动态`}
                  className={`w-3.5 h-3.5 rounded-[4px] border transition-transform hover:scale-125 cursor-pointer ${bg}`}
                />
              );
            })}
          </div>
        </div>
      </section>

      {/* 2. 公开月历 + 同日多条聚合列表 */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 glass-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-ink inline-flex items-center gap-2">
              <CalendarDays className="w-4 h-4 text-life" />
              <span className="font-mono tabular-nums">
                {year} 年 {month} 月
              </span>
            </h2>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                aria-label="上个月"
                className="min-w-[34px] min-h-[34px] rounded-lg border border-line bg-surface-solid inline-flex items-center justify-center text-muted hover:text-ink cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => shiftMonth(1)}
                aria-label="下个月"
                className="min-w-[34px] min-h-[34px] rounded-lg border border-line bg-surface-solid inline-flex items-center justify-center text-muted hover:text-ink cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1.5 text-center text-xs">
            {['一', '二', '三', '四', '五', '六', '日'].map((d) => (
              <span key={d} className="py-1 text-muted font-medium">
                {d}
              </span>
            ))}
            {Array.from({ length: firstWeekday }).map((_, i) => (
              <span key={`pad-${i}`} />
            ))}
            {Array.from({ length: daysInMonth }, (_, i) => {
              const day = i + 1;
              const iso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
              const evs = data?.month_days[iso] ?? [];
              const selected = iso === selectedDate;
              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => setSelectedDate(iso)}
                  className={`min-h-[42px] rounded-xl border font-mono tabular-nums flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                    selected
                      ? 'bg-ink text-canvas border-ink font-bold'
                      : evs.length > 0
                        ? 'bg-life-soft/70 border-life/30 text-ink font-semibold hover:border-life'
                        : 'bg-surface-solid/60 border-line/60 text-muted hover:text-ink'
                  }`}
                >
                  <span>{day}</span>
                  {evs.length > 0 && (
                    <span className="flex items-center gap-0.5">
                      {evs.slice(0, 3).map((ev, idx) => (
                        <span
                          key={idx}
                          className={`w-1.5 h-1.5 rounded-full ${
                            selected
                              ? 'bg-lamp'
                              : ev.kind === 'photo'
                                ? 'bg-explore'
                                : ev.kind === 'milestone'
                                  ? 'bg-lamp'
                                  : 'bg-life'
                          }`}
                        />
                      ))}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-6 glass-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-line pb-3">
            <h2 className="text-base font-bold text-ink font-mono tabular-nums">{selectedDate}</h2>
            <span className="text-xs text-muted">共 {selectedEvents.length} 条公开记录</span>
          </div>

          {selectedEvents.length === 0 ? (
            <div className="py-12 text-center text-sm text-muted">
              这一天没有公开留痕，也许只是安静地上课、散步或早睡了。
            </div>
          ) : (
            <div className="space-y-3">
              {selectedEvents.map((ev, idx) => (
                <Link
                  key={idx}
                  to={ev.route}
                  className="block rounded-xl border border-line bg-surface-solid/80 hover:border-life p-3.5 transition-colors space-y-1"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span
                      className={`px-2 py-0.5 rounded-full font-semibold ${
                        ev.kind === 'photo'
                          ? 'bg-explore-soft text-explore'
                          : 'bg-life-soft text-life'
                      }`}
                    >
                      {ev.badge || ev.kind}
                    </span>
                    <span className="text-muted">查看 →</span>
                  </div>
                  <div className="text-sm font-bold text-ink">{ev.title}</div>
                  <div className="text-xs text-muted">{ev.summary}</div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 3. 精选时间胶片放映室 */}
      {activeFrame && (
        <section
          className="rounded-2xl bg-[#131718] text-[#f2efe6] border border-line overflow-hidden shadow-xl"
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
        >
          <div className="px-5 py-3.5 border-b border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="inline-flex items-center gap-2 font-mono">
              <Film className="w-4 h-4 text-amber-300" />
              <span>精选时间胶片 · {frameIdx + 1} / {frames.length}</span>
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
                  <img
                    src={activeFrame.image_url}
                    alt={activeFrame.title}
                    className="w-full h-full object-cover"
                  />
                </div>
              ) : (
                <div className="aspect-[16/10] rounded-xl bg-[#1c2322] border border-dashed border-amber-300/35 p-6 flex flex-col justify-between">
                  <span className="font-mono text-xs text-amber-300/80">
                    TYPOGRAPHIC FRAME · {activeFrame.date}
                  </span>
                  <div className="text-xl sm:text-2xl font-bold leading-snug">{activeFrame.title}</div>
                  <span className="font-mono text-xs text-white/50">
                    STATION // {STATION_MAP[activeFrame.station_id].name}
                  </span>
                </div>
              )}
            </div>

            <div className="md:col-span-5 space-y-4">
              <div className="font-mono text-xs text-amber-300">
                {activeFrame.date} · {STATION_MAP[activeFrame.station_id].name}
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

          {/* 胶片条缩略帧切换 */}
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
                  idx === frameIdx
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
