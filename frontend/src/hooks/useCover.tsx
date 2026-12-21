import {
  Component,
  createContext,
  lazy,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ErrorInfo,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import { api } from '@/lib/api';
import { useTheme } from '@/hooks/useTheme';
import type { CoverConfig } from '@/types/api';

const loadCoverStage = () => import('@/components/cover/OrbitalCoverStage');
const OrbitalCoverStage = lazy(loadCoverStage);

export function preloadCoverStage(): void {
  void loadCoverStage();
}

const COVER_SEEN_SESSION_KEY = 'kardy_cover_seen_v1';
const COVER_CONFIG_CACHE_KEY = 'kardy_cover_config_cache_v1';

export const DEFAULT_COVER_CONFIG: CoverConfig = {
  enabled: true,
  show_ring: false,
  show_constellations: true,
};

export function normalizeCoverConfig(raw?: Partial<CoverConfig> | null): CoverConfig {
  return {
    enabled: raw?.enabled ?? DEFAULT_COVER_CONFIG.enabled,
    show_ring: raw?.show_ring ?? DEFAULT_COVER_CONFIG.show_ring,
    show_constellations: raw?.show_constellations ?? DEFAULT_COVER_CONFIG.show_constellations,
  };
}

function readCachedCoverConfig(): CoverConfig {
  if (typeof window === 'undefined') return DEFAULT_COVER_CONFIG;
  try {
    const raw = window.localStorage.getItem(COVER_CONFIG_CACHE_KEY);
    if (!raw) return DEFAULT_COVER_CONFIG;
    return normalizeCoverConfig(JSON.parse(raw) as Partial<CoverConfig>);
  } catch {
    return DEFAULT_COVER_CONFIG;
  }
}

function writeCachedCoverConfig(config: CoverConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(COVER_CONFIG_CACHE_KEY, JSON.stringify(config));
  } catch {
    // 无痕模式忽略
  }
}

function readCoverSeenInTab(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return window.sessionStorage.getItem(COVER_SEEN_SESSION_KEY) === '1';
  } catch {
    return false;
  }
}

function markCoverSeenInTab(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(COVER_SEEN_SESSION_KEY, '1');
  } catch {
    // ignore
  }
}

class CoverErrorBoundary extends Component<
  { children: ReactNode; onRecover: () => void },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    this.props.onRecover();
  }

  render() {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}

export type CoverPhase = 'returning' | 'cover' | 'entering' | 'home';
// 单向状态机：idle -> veil-in -> stage-mounting -> veil-out -> idle（彻底消除竞态卡死）
type ReturnVeilStage = 'idle' | 'veil-in' | 'stage-mounting' | 'veil-out';

interface CoverContextValue {
  phase: CoverPhase;
  isCoverActive: boolean;
  coverConfig: CoverConfig;
  replayCover: (override?: Partial<CoverConfig>) => void;
  syncCoverConfig: (next: CoverConfig) => void;
}

const CoverContext = createContext<CoverContextValue | null>(null);

/**
 * 全站开屏封面调度器：
 * - 策略：每个新浏览器标签页首次打开首页（`/`）时自动展示一次；深链直达不打断，同标签页刷新或回首页不重复弹出。
 * - 零位移全屏锁滚动：封面激活期间切换 `html.cover-active`（100vw 无 15px 白边）并精确补偿 `body.paddingRight`（底层 0px 位移）。
 * - 单向无竞态回退动画：点击「退出」瞬间由纯 CSS 关键帧 0ms 漫起柔雾，240ms 后在雾中挂载 WebGL，首帧绘制完毕后单向淡出并卸载雾幕，交棒给 960ms 3D 升空拉远。
 */
export function CoverProvider({ children }: { children: ReactNode }) {
  const location = useLocation();
  const { theme, source } = useTheme();

  const [coverConfig, setCoverConfig] = useState<CoverConfig>(() => readCachedCoverConfig());
  const [previewOverride, setPreviewOverride] = useState<Partial<CoverConfig> | null>(null);
  const [isManualReplay, setIsManualReplay] = useState(false);
  const [errorEpoch, setErrorEpoch] = useState(0);
  const [veilStage, setVeilStage] = useState<ReturnVeilStage>('idle');

  const mountTimerRef = useRef<number | null>(null);
  const unmountVeilTimerRef = useRef<number | null>(null);
  const configVersionRef = useRef(0);
  const isManualReplayRef = useRef(false);
  isManualReplayRef.current = isManualReplay;

  const [phase, setPhase] = useState<CoverPhase>(() => {
    if (typeof window === 'undefined') return 'home';
    if (window.location.pathname !== '/') {
      markCoverSeenInTab();
      return 'home';
    }
    if (readCoverSeenInTab()) return 'home';
    const cached = readCachedCoverConfig();
    return cached.enabled ? 'cover' : 'home';
  });

  const isCoverActive = phase !== 'home';

  // 统一全周期滚动锁定与零位移补偿
  useEffect(() => {
    if (!isCoverActive) return;
    const root = document.documentElement;
    const prevBodyOverflow = document.body.style.overflow;
    const prevBodyPaddingRight = document.body.style.paddingRight;
    const prevFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const beforeWidth = root.clientWidth;
    root.classList.add('cover-active');
    document.body.style.overflow = 'hidden';
    const widthGain = Math.max(0, root.clientWidth - beforeWidth);
    if (widthGain > 0) {
      const computedPr = parseFloat(window.getComputedStyle(document.body).paddingRight) || 0;
      document.body.style.paddingRight = `${computedPr + widthGain}px`;
    }

    return () => {
      root.classList.remove('cover-active');
      document.body.style.overflow = prevBodyOverflow;
      document.body.style.paddingRight = prevBodyPaddingRight;
      if (prevFocus && prevFocus.isConnected) {
        prevFocus.focus({ preventScroll: true });
      }
    };
  }, [isCoverActive]);

  useEffect(() => {
    if (phase === 'cover' && !isManualReplay) {
      markCoverSeenInTab();
    }
  }, [phase, isManualReplay]);

  useEffect(() => {
    const controller = new AbortController();
    const fetchVersion = configVersionRef.current;
    api
      .getProfile(controller.signal)
      .then((profile) => {
        if (configVersionRef.current !== fetchVersion) return;
        const synced = normalizeCoverConfig(profile.cover);
        setCoverConfig(synced);
        writeCachedCoverConfig(synced);
        if (!synced.enabled && !isManualReplayRef.current) {
          markCoverSeenInTab();
          setPhase((prev) => (prev === 'cover' ? 'home' : prev));
        }
      })
      .catch(() => {
        // 离线或取消时沿用本地缓存配置
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (location.pathname !== '/' && !isManualReplay && phase === 'cover') {
      markCoverSeenInTab();
      setPhase('home');
    }
  }, [location.pathname, isManualReplay, phase]);

  const clearReturnTimers = useCallback(() => {
    if (mountTimerRef.current !== null) {
      window.clearTimeout(mountTimerRef.current);
      mountTimerRef.current = null;
    }
    if (unmountVeilTimerRef.current !== null) {
      window.clearTimeout(unmountVeilTimerRef.current);
      unmountVeilTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearReturnTimers, [clearReturnTimers]);

  const syncCoverConfig = useCallback((next: CoverConfig) => {
    configVersionRef.current += 1;
    const normalized = normalizeCoverConfig(next);
    setCoverConfig(normalized);
    writeCachedCoverConfig(normalized);
  }, []);

  const replayCover = useCallback(
    (override?: Partial<CoverConfig>) => {
      clearReturnTimers();
      preloadCoverStage();
      setErrorEpoch((n) => n + 1);
      setPreviewOverride(override ?? null);
      setIsManualReplay(true);
      setVeilStage('veil-in');
      setPhase('returning');

      // 240ms 后柔雾已完全铺展，此时在雾中挂载 WebGL，着色器编译完全不可察觉
      mountTimerRef.current = window.setTimeout(() => {
        mountTimerRef.current = null;
        setVeilStage((cur) => (cur === 'veil-in' ? 'stage-mounting' : cur));
        setPhase((cur) => (cur === 'returning' ? 'cover' : cur));
      }, 240);
    },
    [clearReturnTimers],
  );

  // WebGL 首帧绘制完成后单向切入 veil-out 并 380ms 后彻底卸载雾幕 DOM（绝不可能反向卡在 opacity: 1）
  const handleStageReady = useCallback(() => {
    setVeilStage((cur) => {
      if (cur === 'idle' || cur === 'veil-out') return cur;
      return 'veil-out';
    });
    if (unmountVeilTimerRef.current !== null) window.clearTimeout(unmountVeilTimerRef.current);
    unmountVeilTimerRef.current = window.setTimeout(() => {
      unmountVeilTimerRef.current = null;
      setVeilStage('idle');
    }, 380);
  }, []);

  const handleStartEnter = useCallback(() => {
    clearReturnTimers();
    setVeilStage('idle');
    markCoverSeenInTab();
    setPhase('entering');
  }, [clearReturnTimers]);

  const handleFinishEnter = useCallback(() => {
    clearReturnTimers();
    markCoverSeenInTab();
    setVeilStage('idle');
    setPreviewOverride(null);
    setIsManualReplay(false);
    setPhase('home');
  }, [clearReturnTimers]);

  const effectiveConfig = useMemo<CoverConfig>(
    () => (previewOverride ? normalizeCoverConfig({ ...coverConfig, ...previewOverride }) : coverConfig),
    [coverConfig, previewOverride],
  );

  const value = useMemo<CoverContextValue>(
    () => ({
      phase,
      isCoverActive,
      coverConfig,
      replayCover,
      syncCoverConfig,
    }),
    [phase, isCoverActive, coverConfig, replayCover, syncCoverConfig],
  );

  const dark = theme === 'dark';
  const shouldMountStage = isCoverActive && (!isManualReplay || veilStage !== 'veil-in');

  const returnVeilBg = dark
    ? 'radial-gradient(ellipse 86% 78% at 50% 56%, rgba(15,24,38,0.90), rgba(8,14,24,0.98) 78%)'
    : 'radial-gradient(ellipse 84% 76% at 62% 54%, rgba(253,222,190,0.94), rgba(182,232,240,0.95) 48%, rgba(232,243,250,0.98) 88%)';

  const coverPortal =
    isCoverActive && typeof document !== 'undefined'
      ? createPortal(
          <>
            {shouldMountStage && (
              <CoverErrorBoundary key={errorEpoch} onRecover={handleFinishEnter}>
                <Suspense
                  fallback={
                    isManualReplay ? null : (
                      <div
                        aria-hidden="true"
                        className="fixed inset-0 z-[120]"
                        style={{
                          background: dark
                            ? 'linear-gradient(180deg, #040912 0%, #091526 55%, #0c1d30 100%)'
                            : 'linear-gradient(180deg, #08182e 0%, #174060 56%, #5691a6 100%)',
                        }}
                      />
                    )
                  }
                >
                  <OrbitalCoverStage
                    config={effectiveConfig}
                    dark={dark}
                    themeSource={source}
                    animateIn={isManualReplay}
                    onReady={handleStageReady}
                    onStartEnter={handleStartEnter}
                    onFinishEnter={handleFinishEnter}
                  />
                </Suspense>
              </CoverErrorBoundary>
            )}

            {/* 退出回退时的纯 CSS 0ms 瞬时柔雾幕：单向 veil-in -> stage-mounting -> veil-out -> 彻底卸载 */}
            {veilStage !== 'idle' && (
              <div
                aria-hidden="true"
                className={`fixed inset-0 z-[125] pointer-events-none transition-opacity duration-[360ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  veilStage === 'veil-out' ? 'opacity-0' : 'opacity-100'
                }`}
                style={{
                  background: returnVeilBg,
                  animation:
                    veilStage === 'veil-in'
                      ? 'coverMistFadeIn 240ms cubic-bezier(0.22, 1, 0.36, 1) forwards'
                      : undefined,
                }}
              />
            )}
          </>,
          document.body,
        )
      : null;

  return (
    <CoverContext.Provider value={value}>
      {children}
      {coverPortal}
    </CoverContext.Provider>
  );
}

export function useCover(): CoverContextValue {
  const ctx = useContext(CoverContext);
  if (!ctx) {
    throw new Error('useCover 必须在 CoverProvider 内部调用');
  }
  return ctx;
}
