import { useEffect, useState } from 'react';

export type ArtworkKind = 'portrait' | 'square' | 'landscape' | 'panorama' | 'typography';

export interface ArtworkMetrics {
  status: 'empty' | 'loading' | 'loaded' | 'error';
  width: number;
  height: number;
  ratio: number;
  kind: ArtworkKind;
  /** 低分辨率横图（如 460x215 Steam header）限制最大展示宽，严禁硬拉成糊图 */
  isLowResLandscape: boolean;
  /** 低分辨率全景限制最大展示宽 */
  isLowResPanorama: boolean;
}

export const EMPTY_METRICS: ArtworkMetrics = {
  status: 'empty',
  width: 0,
  height: 0,
  ratio: 1,
  kind: 'typography',
  isLowResLandscape: false,
  isLowResPanorama: false,
};

const metricsCache = new Map<string, ArtworkMetrics>();
const inflightMap = new Map<string, Promise<ArtworkMetrics>>();
let cacheEpoch = 0;

/** 清理缓存并递增代次，彻底阻止清理前在途请求完成后回写私密封面元数据 */
export function clearArtworkMetricsCache(): void {
  cacheEpoch += 1;
  metricsCache.clear();
  inflightMap.clear();
}

export function getCachedArtworkMetrics(url?: string | null): ArtworkMetrics | undefined {
  const clean = (url ?? '').trim();
  if (!clean) return EMPTY_METRICS;
  return metricsCache.get(clean);
}

export function classifyArtwork(width: number, height: number): ArtworkMetrics {
  if (!width || !height) {
    return { ...EMPTY_METRICS, status: 'error' };
  }
  const ratio = width / height;
  let kind: ArtworkKind;
  if (ratio < 0.9) kind = 'portrait';
  else if (ratio < 1.4) kind = 'square';
  else if (ratio < 2.6) kind = 'landscape';
  else kind = 'panorama';

  return {
    status: 'loaded',
    width,
    height,
    ratio,
    kind,
    isLowResLandscape: kind === 'landscape' && width <= 680,
    isLowResPanorama: kind === 'panorama' && width <= 720,
  };
}

/**
 * 探测并按 URL 内存缓存成功加载的图片尺寸与画幅类型
 * - 统一开启 no-referrer，避免外部图床防盗链导致探测失败
 * - 带代次校验，防止退出登录后在途请求回写缓存
 */
export function probeArtwork(url: string): Promise<ArtworkMetrics> {
  const clean = url.trim();
  if (!clean) return Promise.resolve(EMPTY_METRICS);

  const cached = metricsCache.get(clean);
  if (cached) return Promise.resolve(cached);

  const existing = inflightMap.get(clean);
  if (existing) return existing;

  const requestEpoch = cacheEpoch;
  const promise = new Promise<ArtworkMetrics>((resolve) => {
    if (typeof window === 'undefined') {
      resolve(EMPTY_METRICS);
      return;
    }
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    img.decoding = 'async';
    img.onload = () => {
      const m = classifyArtwork(img.naturalWidth, img.naturalHeight);
      if (m.status === 'loaded' && requestEpoch === cacheEpoch) {
        metricsCache.set(clean, m);
      }
      if (inflightMap.get(clean) === promise) {
        inflightMap.delete(clean);
      }
      resolve(m);
    };
    img.onerror = () => {
      if (inflightMap.get(clean) === promise) {
        inflightMap.delete(clean);
      }
      resolve({ ...EMPTY_METRICS, status: 'error' });
    };
    img.src = clean;
  });

  inflightMap.set(clean, promise);
  return promise;
}

/**
 * 单张作品共享尺寸读取 Hook（优先同步命中缓存，零重复创建 Image、零版式闪烁）
 */
export function useArtworkMetrics(url?: string | null): ArtworkMetrics {
  const clean = (url ?? '').trim();
  const cached = clean ? metricsCache.get(clean) : undefined;
  const [asyncResult, setAsyncResult] = useState<{ url: string; metrics: ArtworkMetrics } | null>(null);

  useEffect(() => {
    if (!clean || metricsCache.has(clean)) return;
    let cancelled = false;
    void probeArtwork(clean).then((res) => {
      if (!cancelled) setAsyncResult({ url: clean, metrics: res });
    });
    return () => {
      cancelled = true;
    };
  }, [clean]);

  if (!clean) return EMPTY_METRICS;
  if (cached) return cached;
  if (asyncResult && asyncResult.url === clean) return asyncResult.metrics;
  return { ...EMPTY_METRICS, status: 'loading' };
}

/**
 * 批量探测窗口内可见作品，同时对全量列表保留已命中缓存（长列表切卡时底部 Dock 槽位永不跳变）
 */
export function useBatchArtworkMetrics(probeUrls: string[]): {
  getMetricsByUrl: (url?: string | null) => ArtworkMetrics;
} {
  const uniqueUrlsKey = Array.from(new Set(probeUrls.map((u) => u.trim()).filter(Boolean))).join('\n');
  const [errorUrls, setErrorUrls] = useState<Record<string, true>>({});
  const [, setRevision] = useState(0);

  useEffect(() => {
    if (!uniqueUrlsKey) return;
    let cancelled = false;
    const list = uniqueUrlsKey.split('\n');
    for (const url of list) {
      if (metricsCache.has(url)) continue;
      void probeArtwork(url).then((res) => {
        if (cancelled) return;
        if (res.status === 'error') {
          setErrorUrls((prev) => (prev[url] ? prev : { ...prev, [url]: true }));
        } else {
          setErrorUrls((prev) => {
            if (!prev[url]) return prev;
            const next = { ...prev };
            delete next[url];
            return next;
          });
          setRevision((r) => r + 1);
        }
      });
    }
    return () => {
      cancelled = true;
    };
  }, [uniqueUrlsKey]);

  const getMetricsByUrl = (url?: string | null): ArtworkMetrics => {
    const clean = (url ?? '').trim();
    if (!clean) return EMPTY_METRICS;
    const cached = metricsCache.get(clean);
    if (cached) return cached;
    if (errorUrls[clean]) return { ...EMPTY_METRICS, status: 'error' };
    return { ...EMPTY_METRICS, status: 'loading' };
  };

  return { getMetricsByUrl };
}

/**
 * 极短评语判断：如 7 字「心脏撒撒给油！」走大号衬线题辞版式；长评走清爽阅读版式
 */
export function isShortEpigraph(comment: string): boolean {
  const text = comment.trim();
  return text.length > 0 && text.length <= 24 && !text.includes('\n');
}

export interface CategoryFrameSpec {
  width: number;
  height: number;
  aspectCss: string;
}

/**
 * 按作品分类统一 3D 展映幕卡片画幅（在保留居中主体的前提下轻裁超宽边缘，确保同类作品大小齐整）
 * - game: 2:1 (408×204) —— 艾尔登法环 3.1:1 裁去左右暗雾保留核心主体，与死亡搁浅 460×215 完美同宽同高且不放大低清图
 * - movie / anime / book: 2:3 (192×288) —— 海报与书封经典竖版比例，同类高度完全一致
 * - music: 1:1 (244×244) —— 专辑方封
 * - other: 4:3 (296×222) —— 均衡横版
 */
export function getCategoryCoverFrame(
  category: 'movie' | 'anime' | 'book' | 'game' | 'music' | 'other',
  stageWidth: number,
): CategoryFrameSpec {
  const scale = Math.max(0.56, Math.min(1, stageWidth / 940));

  let baseW = 296;
  let baseH = 222;
  let aspectCss = '4 / 3';

  if (category === 'game') {
    baseW = 408;
    baseH = 204;
    aspectCss = '2 / 1';
  } else if (category === 'movie' || category === 'anime' || category === 'book') {
    baseW = 192;
    baseH = 288;
    aspectCss = '2 / 3';
  } else if (category === 'music') {
    baseW = 244;
    baseH = 244;
    aspectCss = '1 / 1';
  }

  const maxW = Math.max(180, Math.round(stageWidth - 44));
  const width = Math.min(Math.round(baseW * scale), maxW);
  const ratio = baseW / baseH;
  const height = Math.round(width / ratio);

  return { width, height, aspectCss };
}

/**
 * 按分类统一底部磁吸 Dock 缩略图宽度（统一 48px 高度，同类缩略图尺寸一致且零异步加载跳变）
 */
export function getCategoryDockWidth(
  category: 'movie' | 'anime' | 'book' | 'game' | 'music' | 'other',
): number {
  if (category === 'game') return 96;
  if (category === 'movie' || category === 'anime' || category === 'book') return 36;
  if (category === 'music') return 48;
  return 64;
}
