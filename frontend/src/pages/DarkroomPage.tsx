import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { m } from 'motion/react';
import { Camera, Film, LayoutGrid, RefreshCw } from 'lucide-react';
import { api } from '@/lib/api';
import { PAGE_TRANSITION } from '@/lib/motion';
import { COLOR_TONE_LABELS, formatExifLine } from '@/lib/utils';
import { DarkroomLightbox } from '@/components/photo/DarkroomLightbox';
import type { PublicPhoto, PublicPhotoRoll } from '@/types/api';

const PAGE_SIZE = 18;

/**
 * 摄影暗房（/darkroom 与 /darkroom/roll/:slug）
 * - 支持 URL 胶卷路由与 ?photo={id} 深链自动定位灯箱
 * - 展墙模式：保原图构图比例不裁切 + 分页加载更多 + 键盘无障碍卡片按钮
 * - 胶卷模式：按一次出行成卷归档，带模拟底片帧号
 */
export default function DarkroomPage() {
  const navigate = useNavigate();
  const { slug: rollParam } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const [view, setView] = useState<'wall' | 'rolls'>('wall');
  const [rolls, setRolls] = useState<PublicPhotoRoll[]>([]);
  const [photos, setPhotos] = useState<PublicPhoto[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [focalOptions, setFocalOptions] = useState<string[]>(['35mm', '50mm']);
  const [color, setColor] = useState<string>('all');
  const [focal, setFocal] = useState<string>('all');
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [deepLinkPhoto, setDeepLinkPhoto] = useState<PublicPhoto | null>(null);
  const queryEpochRef = useRef(0);

  const activeRoll = rollParam || searchParams.get('roll') || '';
  const photoQueryId = searchParams.get('photo') || '';

  useEffect(() => {
    const controller = new AbortController();
    api
      .getPhotoRolls(controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) setRolls(res);
      })
      .catch(() => {});
    api
      .getPhotos({ page: 1, page_size: 48 }, controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return;
        const focals = Array.from(
          new Set(res.items.map((p) => p.exif_public.focal_length).filter((v): v is string => Boolean(v))),
        ).sort();
        if (focals.length > 0) setFocalOptions(focals);
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  const loadPhotos = useCallback(
    async (pageNum: number, append: boolean, signal?: AbortSignal) => {
      if (!append) queryEpochRef.current += 1;
      const epoch = queryEpochRef.current;
      if (append) {
        setLoadingMore(true);
      } else {
        setLoading(true);
      }
      setError('');
      try {
        const res = await api.getPhotos(
          {
            roll_slug: activeRoll || undefined,
            color,
            focal,
            page: pageNum,
            page_size: view === 'rolls' ? 48 : PAGE_SIZE,
          },
          signal,
        );
        if (signal?.aborted || epoch !== queryEpochRef.current) return;
        setTotal(res.total);
        setPhotos((prev) => (append ? [...prev, ...res.items] : res.items));
      } catch (err) {
        if (signal?.aborted || epoch !== queryEpochRef.current) return;
        setError(err instanceof Error ? err.message : '加载照片失败');
      } finally {
        if (!signal?.aborted && epoch === queryEpochRef.current) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [activeRoll, color, focal, view],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadPhotos(1, false, controller.signal);
    return () => controller.abort();
  }, [loadPhotos]);

  // ?photo={id} 深链定位：先在当前列表查找，找不到再直连单张详情 API
  useEffect(() => {
    if (!photoQueryId) {
      setDeepLinkPhoto(null);
      return;
    }
    const parsedId = Number(photoQueryId);
    if (!Number.isInteger(parsedId) || parsedId <= 0) {
      setDeepLinkPhoto(null);
      return;
    }
    const existingIdx = photos.findIndex((p) => p.id === parsedId);
    if (existingIdx >= 0) {
      setDeepLinkPhoto(null);
      setLightboxIdx(existingIdx);
      return;
    }
    if (loading) return;
    const controller = new AbortController();
    api
      .getPhotoById(parsedId, controller.signal)
      .then((photo) => {
        if (!controller.signal.aborted && photo) {
          setDeepLinkPhoto(photo);
          setLightboxIdx(0);
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [photoQueryId, photos, loading]);

  const clearRollFilter = () => {
    if (rollParam) {
      navigate('/darkroom');
    } else {
      const next = new URLSearchParams(searchParams);
      next.delete('roll');
      setSearchParams(next);
    }
  };

  const closeLightbox = () => {
    setLightboxIdx(null);
    setDeepLinkPhoto(null);
    if (searchParams.has('photo')) {
      const next = new URLSearchParams(searchParams);
      next.delete('photo');
      setSearchParams(next, { replace: true });
    }
  };

  const lightboxPhotos = deepLinkPhoto ? [deepLinkPhoto] : photos;

  return (
    <m.div {...PAGE_TRANSITION} className="space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <span className="text-xs font-mono text-life inline-flex items-center gap-1.5">
            <Camera className="w-3.5 h-3.5" /> DARKROOM · 摄影与光影
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink mt-1">
            拍下的光影档案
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

      {/* 色系 / 焦段 / 胶卷筛选 */}
      <div className="glass-card rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['all', 'warm', 'blue', 'green', 'mono', 'neutral'] as const).map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setColor(c)}
              className={`px-2.5 py-1 rounded-full border cursor-pointer transition-colors ${
                color === c
                  ? 'bg-life-soft border-life/30 text-life font-semibold'
                  : 'border-line bg-surface-solid text-muted hover:text-ink'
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
                focal === f
                  ? 'bg-explore-soft border-explore/30 text-explore font-semibold'
                  : 'border-line bg-surface-subtle text-muted'
              }`}
            >
              {f === 'all' ? '全部焦段' : f}
            </button>
          ))}
          {activeRoll && (
            <button
              type="button"
              onClick={clearRollFilter}
              className="px-2.5 py-1 rounded-lg bg-ink text-canvas cursor-pointer"
            >
              清除胶卷筛选 ×
            </button>
          )}
        </div>
      </div>

      {error ? (
        <div className="glass-card rounded-2xl p-8 text-center space-y-3">
          <p className="text-sm text-explore">{error}</p>
          <button
            type="button"
            onClick={() => void loadPhotos(1, false)}
            className="min-h-[36px] px-4 py-1.5 rounded-xl bg-ink text-canvas text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> 重新加载
          </button>
        </div>
      ) : loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[0, 1, 2, 3, 4, 5].map((k) => (
            <div key={k} className="glass-card rounded-2xl h-64 animate-pulse bg-surface-subtle/60" />
          ))}
        </div>
      ) : photos.length === 0 ? (
        <div className="glass-card rounded-2xl p-10 text-center space-y-3">
          <p className="text-sm text-muted">当前筛选条件下暂无符合的照片。</p>
          <button
            type="button"
            onClick={() => {
              setColor('all');
              setFocal('all');
              clearRollFilter();
            }}
            className="min-h-[36px] px-4 py-1.5 rounded-xl bg-ink text-canvas text-xs font-semibold cursor-pointer"
          >
            重置全部筛选
          </button>
        </div>
      ) : view === 'wall' ? (
        <>
          <section className="columns-1 sm:columns-2 lg:columns-3 gap-4 space-y-4">
            {photos.map((photo, idx) => (
              <figure
                key={photo.id}
                className="break-inside-avoid glass-card glass-card-interactive rounded-2xl overflow-hidden group"
              >
                <button
                  type="button"
                  onClick={() => {
                    setDeepLinkPhoto(null);
                    setLightboxIdx(idx);
                  }}
                  aria-label={`查看大图：${photo.back_note || photo.series_tag || '摄影作品'}`}
                  className="block w-full text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-life"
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
                </button>
              </figure>
            ))}
          </section>

          {photos.length < total && (
            <div className="text-center pt-2">
              <button
                type="button"
                disabled={loadingMore}
                onClick={() => void loadPhotos(Math.floor(photos.length / PAGE_SIZE) + 1, true)}
                className="min-h-[40px] px-5 py-2 rounded-xl border border-line bg-surface-solid hover:border-life text-xs font-semibold text-ink cursor-pointer disabled:opacity-60"
              >
                {loadingMore ? '正在加载更多...' : `加载更多照片（已显示 ${photos.length} / ${total}）`}
              </button>
            </div>
          )}
        </>
      ) : (
        <section className="space-y-5">
          {rolls
            .filter((r) => !activeRoll || r.slug === activeRoll)
            .map((roll) => {
              const rollPhotos = photos.filter((p) => p.roll_slug === roll.slug);
              if (rollPhotos.length === 0) return null;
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
                            onClick={() => {
                              setDeepLinkPhoto(null);
                              setLightboxIdx(globalIdx);
                            }}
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

      {lightboxIdx !== null && lightboxPhotos.length > 0 && (
        <DarkroomLightbox
          photos={lightboxPhotos}
          currentIndex={Math.min(lightboxIdx, lightboxPhotos.length - 1)}
          onClose={closeLightbox}
          onChangeIndex={setLightboxIdx}
        />
      )}
    </m.div>
  );
}
