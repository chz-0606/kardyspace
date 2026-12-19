import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { m } from 'motion/react';
import { Camera, Film, LayoutGrid } from 'lucide-react';
import { api } from '@/lib/api';
import { PAGE_TRANSITION } from '@/lib/motion';
import { COLOR_TONE_LABELS, formatExifLine } from '@/lib/utils';
import { DarkroomLightbox } from '@/components/photo/DarkroomLightbox';
import type { PublicPhoto, PublicPhotoRoll } from '@/types/api';

/**
 * 暗房（/darkroom）：相机摄影展厅
 * - 展墙模式：严格保留原图横竖构图比例（不裁切），CSS 多列瀑布画廊 + 悬停极简参数
 * - 胶卷模式：按一次出行成卷归档，带模拟底片齿孔与 01A/02A 帧号
 * - 点击任意照片打开暗房沉浸灯箱（EXIF 参数铭牌可隐藏 + 翻转看背面）
 */
export default function DarkroomPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [view, setView] = useState<'wall' | 'rolls'>('wall');
  const [rolls, setRolls] = useState<PublicPhotoRoll[]>([]);
  const [photos, setPhotos] = useState<PublicPhoto[]>([]);
  const [focalOptions, setFocalOptions] = useState<string[]>(['35mm', '50mm']);
  const [color, setColor] = useState<string>('all');
  const [focal, setFocal] = useState<string>('all');
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);

  const activeRoll = searchParams.get('roll') || '';

  useEffect(() => {
    api.getPhotoRolls().then(setRolls);
    api.getPhotos().then((res) => {
      const focals = Array.from(
        new Set(res.items.map((p) => p.exif_public.focal_length).filter((v): v is string => Boolean(v))),
      ).sort();
      if (focals.length > 0) setFocalOptions(focals);
    });
  }, []);

  useEffect(() => {
    api
      .getPhotos({ roll_slug: activeRoll || undefined, color, focal })
      .then((res) => setPhotos(res.items));
  }, [activeRoll, color, focal]);

  return (
    <m.div {...PAGE_TRANSITION} className="space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <span className="text-xs font-mono text-life inline-flex items-center gap-1.5">
            <Camera className="w-3.5 h-3.5" /> DARKROOM · 暗房摄影
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink mt-1">
            相机拍下的光影档案
          </h1>
          <p className="text-sm text-muted mt-1">
            保留每一张横竖原始构图比例；点开大图自动进入护眼暗房灯箱，可看 EXIF 参数与照片背面。
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-line bg-surface p-1 text-xs shrink-0">
          <button
            type="button"
            onClick={() => setView('wall')}
            className={`min-h-[36px] px-3 py-1.5 rounded-lg font-medium inline-flex items-center gap-1.5 cursor-pointer ${
              view === 'wall' ? 'bg-ink text-canvas' : 'text-muted hover:text-ink'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" /> 展墙模式
          </button>
          <button
            type="button"
            onClick={() => setView('rolls')}
            className={`min-h-[36px] px-3 py-1.5 rounded-lg font-medium inline-flex items-center gap-1.5 cursor-pointer ${
              view === 'rolls' ? 'bg-ink text-canvas' : 'text-muted hover:text-ink'
            }`}
          >
            <Film className="w-3.5 h-3.5" /> 胶卷印样
          </button>
        </div>
      </header>

      {/* 摄影师筛选栏（色系 / 焦段 / 胶卷） */}
      <div className="glass-card rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['all', 'warm', 'blue', 'green', 'mono'] as const).map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setColor(c)}
              className={`px-2.5 py-1 rounded-full border cursor-pointer transition-colors ${
                color === c ? 'bg-life-soft border-life/30 text-life font-semibold' : 'border-line bg-surface-solid text-muted hover:text-ink'
              }`}
            >
              {COLOR_TONE_LABELS[c]}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 font-mono">
          {(['all', ...focalOptions] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFocal(f)}
              className={`px-2.5 py-1 rounded-lg border cursor-pointer ${
                focal === f ? 'bg-explore-soft border-explore/30 text-explore font-semibold' : 'border-line bg-surface-subtle text-muted'
              }`}
            >
              {f === 'all' ? '全部焦段' : f}
            </button>
          ))}
          {activeRoll && (
            <button
              type="button"
              onClick={() => setSearchParams({})}
              className="px-2.5 py-1 rounded-lg bg-ink text-canvas cursor-pointer"
            >
              清除胶卷筛选 ×
            </button>
          )}
        </div>
      </div>

      {photos.length === 0 ? (
        <div className="glass-card rounded-2xl p-10 text-center space-y-3">
          <p className="text-sm text-muted">当前筛选条件下暂无符合的照片。</p>
          <button
            type="button"
            onClick={() => {
              setColor('all');
              setFocal('all');
              setSearchParams({});
            }}
            className="min-h-[36px] px-4 py-1.5 rounded-xl bg-ink text-canvas text-xs font-semibold cursor-pointer"
          >
            重置全部筛选
          </button>
        </div>
      ) : view === 'wall' ? (
        /* 展墙模式：CSS columns 保原比例零裁切 */
        <section className="columns-1 sm:columns-2 lg:columns-3 gap-4 space-y-4">
          {photos.map((photo, idx) => (
            <figure
              key={photo.id}
              onClick={() => setLightboxIdx(idx)}
              className="break-inside-avoid glass-card glass-card-interactive rounded-2xl overflow-hidden group cursor-pointer"
            >
              <div className="relative overflow-hidden bg-surface-subtle">
                <img
                  src={photo.thumb_url}
                  alt={photo.back_note || photo.series_tag || '摄影作品'}
                  width={photo.width}
                  height={photo.height}
                  loading="lazy"
                  className="w-full h-auto block transition-transform duration-500 group-hover:scale-[1.02]"
                />
                <div className="absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-black/65 via-black/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity text-white text-xs">
                  <div className="font-medium">{photo.exif_public.location || photo.series_tag}</div>
                  <div className="font-mono text-[11px] text-white/80">{formatExifLine(photo.exif_public)}</div>
                </div>
              </div>
              <figcaption className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                <span className="font-medium text-ink truncate">{photo.series_tag || '未分类'}</span>
                <span className="font-mono text-[11px] text-muted shrink-0 tabular-nums">
                  {photo.exif_public.focal_length} · {photo.exif_public.aperture}
                </span>
              </figcaption>
            </figure>
          ))}
        </section>
      ) : (
        /* 胶卷印样模式（Contact Sheet） */
        <section className="space-y-5">
          {rolls.map((roll) => {
            const rollPhotos = photos.filter((p) => p.roll_slug === roll.slug);
            return (
              <div key={roll.slug} className="glass-card rounded-2xl p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-bold text-ink">{roll.title}</h2>
                    <p className="text-xs text-muted mt-0.5">{roll.description}</p>
                  </div>
                  <span className="text-xs font-mono text-muted">
                    {roll.shot_date} · {roll.location}
                  </span>
                </div>

                <div className="rounded-xl bg-[#141718] p-3.5 text-[#ece9df]">
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                    {rollPhotos.map((p, i) => {
                      const globalIdx = photos.findIndex((item) => item.id === p.id);
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setLightboxIdx(globalIdx)}
                          className="text-left group cursor-pointer space-y-1.5"
                        >
                          <div className="flex items-center justify-between font-mono text-[10px] text-amber-300/80">
                            <span>{String(i + 1).padStart(2, '0')}A</span>
                            <span>{p.exif_public.focal_length}</span>
                          </div>
                          <div className="aspect-[3/2] rounded overflow-hidden bg-black">
                            <img
                              src={p.thumb_url}
                              alt={p.back_note}
                              className="w-full h-full object-cover opacity-90 group-hover:opacity-100 transition-opacity"
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })}
        </section>
      )}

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
