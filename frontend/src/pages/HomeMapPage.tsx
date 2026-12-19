import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { m } from 'motion/react';
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  Camera,
  ExternalLink,
  Lock,
  Mail,
  RotateCw,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { HOME_MODULES, SITE_CONFIG } from '@/config/site';
import { api } from '@/lib/api';
import { PAGE_TRANSITION } from '@/lib/motion';
import { formatExifLine, MATURITY_META } from '@/lib/utils';
import { SpotlightCard } from '@/components/common/SpotlightCard';
import { HeroPhotoStack } from '@/components/home/HeroPhotoStack';
import { InteractiveLabCard } from '@/components/home/InteractiveLabCard';
import { DarkroomLightbox } from '@/components/photo/DarkroomLightbox';
import { BUILTIN_TOOLS } from '@/tools/registry';
import type {
  PublicEntrySummary,
  PublicPhoto,
  PublicProfile,
  PublicTimelineResponse,
} from '@/types/api';

/**
 * 首页（/）：现代晨光流光渐变 × 交互式 Bento 个人空间
 * ------------------------------------------------------------
 * 设计原则：
 * 1. 彻底告别猜谜站名：每个卡片都有清晰标题 + 一句话用途说明，一秒看懂。
 * 2. 首页直接可玩：3D 叠放相片堆、手风琴展开光影横卷、PWM 呼吸灯与 ROS 2 迷你寻路、
 *    笔记即时筛选、微工具直达、可翻转立体名片与明信片全部在首页原生交互。
 * 3. 模块显隐与顺序受 src/config/site.ts 的 HOME_MODULES 统一控制，方便后期运维。
 */
export default function HomeMapPage() {
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [photos, setPhotos] = useState<PublicPhoto[]>([]);
  const [notes, setNotes] = useState<PublicEntrySummary[]>([]);
  const [river, setRiver] = useState<PublicEntrySummary[]>([]);
  const [timeline, setTimeline] = useState<PublicTimelineResponse | null>(null);

  const [nowIdx, setNowIdx] = useState(0);
  const [clockStr, setClockStr] = useState('');
  const [expandedPhoto, setExpandedPhoto] = useState(0);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [noteFilter, setNoteFilter] = useState<'all' | 'til' | 'note'>('all');
  const [aboutFlipped, setAboutFlipped] = useState(false);
  const [postcardFlipped, setPostcardFlipped] = useState(false);

  useEffect(() => {
    api.getProfile().then(setProfile);
    api.getPhotos().then((res) => setPhotos(res.items));
    api.getEntries({ station: 'library' }).then((res) => setNotes(res.items));
    api.getEntries({ station: 'river' }).then((res) => setRiver(res.items));
    api.getTimeline(2026, 12).then(setTimeline);
  }, []);

  // 实时东八区电子时钟（给首页带来低调的鲜活生命力）
  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      setClockStr(
        now.toLocaleTimeString('zh-CN', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: false,
        }),
      );
    };
    updateClock();
    const id = setInterval(updateClock, 1000);
    return () => clearInterval(id);
  }, []);

  const focusList = profile?.now.focus ?? [];
  const visibleNotes = notes
    .filter((n) => noteFilter === 'all' || n.entry_type === noteFilter)
    .slice(0, 3);
  const postcardEntry = river.find((r) => r.cover_url);
  const lockedLetter = river.find((r) => r.entry_type === 'letter' && r.is_locked);
  const daysUntilUnlock = lockedLetter?.unlock_at
    ? Math.max(
        0,
        Math.ceil((new Date(lockedLetter.unlock_at).getTime() - Date.now()) / 86400_000),
      )
    : 194;

  // 最近的 2 条公开时间轴节点
  const recentMilestones = timeline
    ? Object.entries(timeline.month_days)
        .sort(([a], [b]) => b.localeCompare(a))
        .flatMap(([date, evs]) => evs.map((ev) => ({ ...ev, date })))
        .slice(0, 3)
    : [];

  return (
    <m.div {...PAGE_TRANSITION} className="space-y-6">
      {/* ==================== Hero 主视觉带（12 列：7 + 5） ==================== */}
      <SpotlightCard interactive={false} className="p-6 sm:p-8 lg:p-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* 左侧：实时状态 + 流光渐变主标题 + 可切换 /now 近况 */}
          <div className="lg:col-span-7 space-y-5">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-life-soft border border-life/25 text-life font-semibold">
                <span className="lamp-pulse w-2 h-2 rounded-full bg-life" />
                {SITE_CONFIG.hero.statusText}
              </span>
              <span className="px-3 py-1 rounded-full bg-surface-subtle border border-line font-mono tabular-nums text-muted">
                UTC+8 · {clockStr || '21:45:00'}
              </span>
            </div>

            <h1 className="text-[1.65rem] sm:text-4xl lg:text-[2.75rem] font-extrabold tracking-tight leading-[1.2] text-ink text-balance">
              {SITE_CONFIG.hero.headlineLine1}
              <br />
              <span className="gradient-text">{SITE_CONFIG.hero.headlineHighlight}</span>
            </h1>

            <p className="text-sm sm:text-base text-muted leading-relaxed max-w-xl">
              {profile?.bio ??
                '这是我的个人数字空间：存放相机拍下的光影、学习笔记与 TIL、顺手的纯前端微工具，以及偶尔手痒折腾的硬件与 ROS 2 实验。'}
            </p>

            {/* 可点击切换的 /now 近况焦点条 */}
            {focusList.length > 0 && (
              <div className="rounded-2xl bg-surface-subtle/85 border border-line p-3.5 space-y-2.5 max-w-xl">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-life">
                    <Sparkles className="w-3.5 h-3.5" /> /NOW · 最近正在专注
                  </span>
                  <div className="flex items-center gap-1">
                    {focusList.map((_, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setNowIdx(idx)}
                        aria-label={`查看第 ${idx + 1} 条近况`}
                        className={`h-1.5 rounded-full transition-all cursor-pointer ${
                          nowIdx === idx ? 'w-5 bg-life' : 'w-2 bg-line hover:bg-muted'
                        }`}
                      />
                    ))}
                  </div>
                </div>
                <p className="text-xs sm:text-sm font-medium text-ink">
                  {focusList[nowIdx] ?? focusList[0]}
                </p>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                to="/darkroom"
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-ink text-canvas text-sm font-semibold inline-flex items-center gap-2 hover:opacity-90 transition-opacity shadow-sm"
              >
                <Camera className="w-4 h-4" /> 进入摄影暗房
              </Link>
              <Link
                to="/tools"
                className="min-h-[44px] px-5 py-2.5 rounded-xl border border-line bg-surface-solid hover:border-life text-ink text-sm font-semibold inline-flex items-center gap-2 transition-colors"
              >
                <Wrench className="w-4 h-4 text-explore" /> 打开微工具架
              </Link>
              <Link
                to="/desk/write"
                className="min-h-[44px] px-4 py-2.5 rounded-xl text-xs font-semibold text-muted hover:text-life inline-flex items-center gap-1 transition-colors"
              >
                运维增删改内容 <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          {/* 右侧：可交互 3D 相机相片叠放堆 */}
          <div className="lg:col-span-5">
            <HeroPhotoStack photos={photos} onOpenLightbox={setLightboxIdx} />
          </div>
        </div>
      </SpotlightCard>

      {/* ==================== Bento 第一行（12 列：7 + 5） ==================== */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* 左 7 列：相机摄影 · 悬停/点击手风琴展开光影横卷 */}
        {HOME_MODULES.photoRibbon && (
          <SpotlightCard className="lg:col-span-7 p-5 sm:p-6 flex flex-col justify-between gap-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="text-[11px] font-mono uppercase tracking-wider text-life font-semibold">
                  PHOTOGRAPHY · 相机光影
                </span>
                <h2 className="text-lg font-bold text-ink mt-0.5">暗房精选横卷</h2>
                <p className="text-xs text-muted">悬停或点击任意相片平滑展开，点大图进入暗房灯箱</p>
              </div>
              <Link
                to="/darkroom"
                className="shrink-0 min-h-[34px] px-3 py-1 rounded-xl border border-line bg-surface-solid hover:border-life text-xs font-semibold text-ink inline-flex items-center gap-1"
              >
                全部作品 <ArrowUpRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 h-auto sm:h-[225px]">
              {photos.slice(0, 4).map((photo, idx) => {
                const isExp = expandedPhoto === idx;
                return (
                  <button
                    key={photo.id}
                    type="button"
                    onMouseEnter={() => setExpandedPhoto(idx)}
                    onClick={() => (isExp ? setLightboxIdx(idx) : setExpandedPhoto(idx))}
                    style={{ flex: isExp ? 2.8 : 1 }}
                    className="group relative h-36 sm:h-full rounded-2xl overflow-hidden border border-line/80 bg-slate-900 transition-[flex] duration-500 ease-out cursor-pointer text-left"
                  >
                    <img
                      src={photo.thumb_url}
                      alt={photo.series_tag || '摄影作品'}
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                    <div
                      className={`absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-black/75 via-black/30 to-transparent text-white transition-opacity duration-300 ${
                        isExp ? 'opacity-100' : 'opacity-70 sm:opacity-0 sm:group-hover:opacity-100'
                      }`}
                    >
                      <div className="text-xs font-bold truncate">
                        {photo.exif_public.location || photo.series_tag}
                      </div>
                      {isExp && (
                        <div className="font-mono text-[11px] text-white/80 truncate mt-0.5">
                          {formatExifLine(photo.exif_public)} · 点击查看大图
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </SpotlightCard>
        )}

        {/* 右 5 列：动手实验室（单片机 PWM / ROS 2 寻路现场可玩） */}
        {HOME_MODULES.interactiveLab && (
          <div className="lg:col-span-5 h-full">
            <InteractiveLabCard />
          </div>
        )}
      </section>

      {/* ==================== Bento 第二行（12 列：4 + 4 + 4） ==================== */}
      <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-5">
        {/* Col 1：学习笔记 & TIL 便签 */}
        {HOME_MODULES.notesAndTil && (
          <SpotlightCard className="lg:col-span-4 p-5 sm:p-6 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[11px] font-mono uppercase tracking-wider text-explore font-semibold">
                    NOTES &amp; TIL · 学习归档
                  </span>
                  <h2 className="text-lg font-bold text-ink mt-0.5">技术笔记与今日小记</h2>
                </div>
                <BookOpen className="w-5 h-5 text-explore shrink-0" />
              </div>

              {/* 卡片内直接筛选 */}
              <div className="inline-flex rounded-xl border border-line bg-surface-subtle p-0.5 text-xs">
                {(
                  [
                    ['all', '全部'],
                    ['til', 'TIL 短记'],
                    ['note', '长文'],
                  ] as const
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setNoteFilter(k)}
                    className={`px-2.5 py-1 rounded-lg font-medium cursor-pointer ${
                      noteFilter === k ? 'bg-surface-solid text-ink shadow-xs' : 'text-muted'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="space-y-2.5">
                {visibleNotes.map((item) => {
                  const mInfo = item.maturity ? MATURITY_META[item.maturity] : null;
                  return (
                    <Link
                      key={item.slug}
                      to={`/library/${item.slug}`}
                      className="block rounded-xl border border-line/80 bg-surface-solid/80 hover:border-life p-3 transition-colors space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-muted">
                        <span className="text-explore font-semibold uppercase">{item.entry_type}</span>
                        <span>
                          {mInfo ? `${mInfo.icon} ` : ''}
                          {item.occurred_at}
                        </span>
                      </div>
                      <div className="text-sm font-bold text-ink line-clamp-1">{item.title}</div>
                      <p className="text-xs text-muted line-clamp-1">{item.summary}</p>
                    </Link>
                  );
                })}
              </div>
            </div>

            <Link
              to="/library"
              className="pt-3 ticket-divider text-xs font-semibold text-life hover:underline inline-flex items-center justify-between"
            >
              <span>进入笔记图书馆（共 {notes.length} 篇）</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </SpotlightCard>
        )}

        {/* Col 2：高频微工具快捷架 */}
        {HOME_MODULES.quickTools && (
          <SpotlightCard className="lg:col-span-4 p-5 sm:p-6 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[11px] font-mono uppercase tracking-wider text-life font-semibold">
                    UTILITIES · 自造工具
                  </span>
                  <h2 className="text-lg font-bold text-ink mt-0.5">纯前端微工具架</h2>
                  <p className="text-xs text-muted">点开即用，无需后端、不上传本地数据</p>
                </div>
                <Wrench className="w-5 h-5 text-life shrink-0" />
              </div>

              <div className="grid grid-cols-2 gap-2">
                {BUILTIN_TOOLS.map((tool) => (
                  <Link
                    key={tool.key}
                    to={`/tools/${tool.key}`}
                    className="group min-h-[76px] rounded-xl border border-line/80 bg-surface-solid/85 hover:border-life hover:bg-life-soft/40 p-3 transition-all flex flex-col justify-between gap-1.5"
                  >
                    <span
                      className={`text-[10px] font-mono font-semibold truncate ${
                        tool.tone === 'explore' ? 'text-explore' : 'text-life'
                      }`}
                    >
                      {tool.tag}
                    </span>
                    <span className="text-xs font-bold text-ink group-hover:text-life leading-snug line-clamp-2">
                      {tool.title}
                    </span>
                  </Link>
                ))}
              </div>
            </div>

            <Link
              to="/tools"
              className="pt-3 ticket-divider text-xs font-semibold text-life hover:underline inline-flex items-center justify-between"
            >
              <span>全部微工具与精选共享资源</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </SpotlightCard>
        )}

        {/* Col 3：时间脉搏 & 近期节点 */}
        {HOME_MODULES.timelinePulse && (
          <SpotlightCard className="lg:col-span-4 md:col-span-2 p-5 sm:p-6 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[11px] font-mono uppercase tracking-wider text-life font-semibold">
                    TIMELINE · 日历与脉搏
                  </span>
                  <h2 className="text-lg font-bold text-ink mt-0.5">近期更新与重要节点</h2>
                </div>
                <CalendarDays className="w-5 h-5 text-life shrink-0" />
              </div>

              {/* 迷你活跃脉搏条（近 70 天） */}
              <div className="rounded-xl bg-surface-subtle/80 border border-line p-3 space-y-2">
                <div className="flex justify-between text-[11px] font-mono text-muted">
                  <span>近 10 周更新密度</span>
                  <span>2026</span>
                </div>
                <div className="grid grid-flow-col grid-rows-5 gap-1 overflow-hidden">
                  {(timeline?.heatmap ?? []).slice(-70).map((cell) => (
                    <span
                      key={cell.date}
                      title={`${cell.date}：${cell.count} 条`}
                      className={`w-2.5 h-2.5 rounded-[3px] ${
                        cell.count === 0
                          ? 'bg-line/50'
                          : cell.count === 1
                            ? 'bg-life/35'
                            : cell.count === 2
                              ? 'bg-life/70'
                              : 'bg-life'
                      }`}
                    />
                  ))}
                </div>
              </div>

              {/* 最近 3 条公开节点 */}
              <div className="space-y-2">
                {recentMilestones.map((ev, i) => (
                  <Link
                    key={i}
                    to={ev.route}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-surface-solid/80 border border-line/70 hover:border-life transition-colors text-xs"
                  >
                    <span className="truncate font-medium text-ink">{ev.title}</span>
                    <span className="font-mono text-[11px] text-muted shrink-0 tabular-nums">
                      {ev.date.slice(5)}
                    </span>
                  </Link>
                ))}
              </div>
            </div>

            <Link
              to="/timeline"
              className="pt-3 ticket-divider text-xs font-semibold text-life hover:underline inline-flex items-center justify-between"
            >
              <span>打开完整日历与精选时间胶片</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </SpotlightCard>
        )}
      </section>

      {/* ==================== Bento 第三行（12 列：5 + 7，零空洞收口） ==================== */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* 左 5 列：可翻转个人名片 + 装备摘要 */}
        {HOME_MODULES.aboutFlipCard && (
          <SpotlightCard className="lg:col-span-5 p-5 sm:p-6 flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-mono uppercase tracking-wider text-life font-semibold">
                ABOUT · 关于站主
              </span>
              <button
                type="button"
                onClick={() => setAboutFlipped((v) => !v)}
                className="min-h-[32px] px-2.5 py-1 rounded-lg border border-line bg-surface-solid text-xs font-medium text-muted hover:text-ink inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCw className={`w-3.5 h-3.5 transition-transform ${aboutFlipped ? 'rotate-180' : ''}`} />
                {aboutFlipped ? '回正面' : '翻看联系'}
              </button>
            </div>

            {!aboutFlipped ? (
              <div className="space-y-3.5">
                <div className="flex items-center gap-3.5">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-life via-sky-600 to-explore text-white flex items-center justify-center font-mono text-lg font-bold shadow-sm">
                    K
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-ink">{profile?.name ?? 'Kardy'}</h2>
                    <p className="text-xs text-muted">软件工程大三 · {profile?.location ?? '东八区'}</p>
                  </div>
                </div>
                <p className="text-xs sm:text-sm text-muted leading-relaxed">
                  {profile?.tagline ?? '用代码造顺手的工具，用相机收集慢半拍的光影。'}
                </p>
                <div className="flex flex-wrap gap-1.5 text-xs">
                  {['React / FastAPI', '50mm 定焦摄影', 'ROS 2 / Gazebo', '单片机'].map((tag) => (
                    <span key={tag} className="px-2.5 py-1 rounded-full bg-surface-subtle border border-line text-ink">
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="text-sm font-bold text-ink">在这里可以找到我</div>
                {(profile?.links ?? []).map((link) => (
                  <a
                    key={link.label}
                    href={link.url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-between px-3 py-2 rounded-xl bg-surface-solid border border-line hover:border-life text-xs transition-colors"
                  >
                    <span className="font-semibold text-ink">{link.label}</span>
                    <span className="font-mono text-muted inline-flex items-center gap-1">
                      {link.handle} <ExternalLink className="w-3 h-3" />
                    </span>
                  </a>
                ))}
              </div>
            )}

            <Link
              to="/start"
              className="pt-3 ticket-divider text-xs font-semibold text-life hover:underline inline-flex items-center justify-between"
            >
              <span>查看完整 /now 与 /uses 装备清单</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </SpotlightCard>
        )}

        {/* 右 7 列：河堤日常明信片 + 时光信封倒计时 */}
        {HOME_MODULES.riverAndCapsule && (
          <SpotlightCard className="lg:col-span-7 p-5 sm:p-6 flex flex-col justify-between gap-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-[11px] font-mono uppercase tracking-wider text-explore font-semibold">
                  JOURNAL &amp; CAPSULE · 日常随笔与信封
                </span>
                <h2 className="text-lg font-bold text-ink mt-0.5">河堤明信片 &amp; 时光信封</h2>
              </div>
              <Link
                to="/river"
                className="shrink-0 min-h-[34px] px-3 py-1 rounded-xl border border-line bg-surface-solid hover:border-life text-xs font-semibold text-ink inline-flex items-center gap-1"
              >
                全部随笔 <ArrowUpRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {/* 左侧：可点击翻面的明信片 */}
              {postcardEntry && (
                <div className="rounded-2xl border border-line bg-surface-solid/85 p-3.5 flex flex-col justify-between gap-2.5">
                  {!postcardFlipped ? (
                    <>
                      <div className="h-28 rounded-xl overflow-hidden bg-slate-900 relative">
                        <img
                          src={postcardEntry.cover_url ?? ''}
                          alt={postcardEntry.title}
                          className="w-full h-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => setPostcardFlipped(true)}
                          className="absolute top-2 right-2 px-2 py-0.5 rounded-md bg-black/55 text-white text-[11px] cursor-pointer"
                        >
                          ↻ 看背面
                        </button>
                      </div>
                      <div>
                        <Link
                          to={`/river/${postcardEntry.slug}`}
                          className="text-sm font-bold text-ink hover:text-life line-clamp-1"
                        >
                          {postcardEntry.title}
                        </Link>
                        <p className="text-xs text-muted line-clamp-1 mt-0.5">{postcardEntry.summary}</p>
                      </div>
                    </>
                  ) : (
                    <div className="h-full flex flex-col justify-between min-h-[164px]">
                      <div className="flex items-center justify-between text-[11px] font-mono text-explore">
                        <span>POSTCARD BACK</span>
                        <button
                          type="button"
                          onClick={() => setPostcardFlipped(false)}
                          className="text-muted hover:text-ink cursor-pointer"
                        >
                          ↺ 回正面
                        </button>
                      </div>
                      <p className="text-xs font-serif text-ink leading-relaxed">
                        “{String(postcardEntry.extra_meta.postcard_note ?? postcardEntry.summary)}”
                      </p>
                      <span className="text-[11px] font-mono text-muted">
                        📍 {String(postcardEntry.extra_meta.postcard_location ?? '校园西河堤')}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* 右侧：封蜡时光信封倒计时 */}
              <div className="rounded-2xl border border-dashed border-explore/40 bg-explore-soft/45 p-4 flex flex-col justify-between gap-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1 font-semibold text-explore">
                    <Lock className="w-3.5 h-3.5" /> 封蜡时光信封
                  </span>
                  <Mail className="w-4 h-4 text-explore/70" />
                </div>
                <div className="space-y-1">
                  <div className="text-sm font-bold text-ink">
                    {lockedLetter?.title ?? '写给大四毕业那天的自己'}
                  </div>
                  <p className="text-xs text-muted leading-relaxed">
                    正文由后端按服务器时间封存保护，未到拆封日绝不泄露。
                  </p>
                </div>
                <div className="pt-2 border-t border-dashed border-explore/30 flex items-center justify-between font-mono text-xs tabular-nums">
                  <span className="text-muted">解锁：{lockedLetter?.unlock_at ?? '2027-06-30'}</span>
                  <span className="font-bold text-explore">还剩 {daysUntilUnlock} 天</span>
                </div>
              </div>
            </div>
          </SpotlightCard>
        )}
      </section>

      {/* 全站暗房沉浸灯箱 */}
      {lightboxIdx !== null && (
        <DarkroomLightbox
          photos={photos}
          currentIndex={lightboxIdx}
          onClose={() => setLightboxIdx(null)}
          onChangeIndex={setLightboxIdx}
        />
      )}
    </m.div>
  );
}
