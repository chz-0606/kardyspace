import { useCallback, useEffect, useState } from 'react';

export type ThemeMode = 'light' | 'dark';
export type ThemeSource = 'auto-night' | 'auto-system' | 'manual';

interface StoredOverride {
  theme: ThemeMode;
  period: string;
}

interface ThemeSnapshot {
  theme: ThemeMode;
  source: ThemeSource;
}

const OVERRIDE_KEY = 'kardy-theme-override-v2';
const LEGACY_KEY = 'kardy-theme';
const NIGHT_START_HOUR = 18;
const DAY_START_HOUR = 6;

const listeners = new Set<(snap: ThemeSnapshot) => void>();
// 浏览器禁用或写满 localStorage 时的内存兜底覆盖（同样按昼夜段自动失效）
let memoryOverride: StoredOverride | null = null;
let latestSnapshot: ThemeSnapshot | null = null;

function isNightHour(now: Date = new Date()): boolean {
  const hour = now.getHours();
  return hour >= NIGHT_START_HOUR || hour < DAY_START_HOUR;
}

/**
 * 连续昼夜时段标识：
 * - 白昼段：06:00 ~ 17:59 -> "YYYY-MM-DD-day"
 * - 黑夜段：18:00 ~ 次日 05:59 -> 以上一晚日期锚定 "YYYY-MM-DD-night"（跨零点不意外重置）
 */
export function getThemePeriodKey(now: Date = new Date()): string {
  const hour = now.getHours();
  const night = isNightHour(now);
  const anchor = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (hour < DAY_START_HOUR ? 1 : 0));
  const y = anchor.getFullYear();
  const m = String(anchor.getMonth() + 1).padStart(2, '0');
  const d = String(anchor.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}-${night ? 'night' : 'day'}`;
}

function getMsUntilNextBoundary(now: Date = new Date()): number {
  const h = now.getHours();
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 250);
  if (h < DAY_START_HOUR) {
    next.setHours(DAY_START_HOUR);
  } else if (h < NIGHT_START_HOUR) {
    next.setHours(NIGHT_START_HOUR);
  } else {
    next.setDate(next.getDate() + 1);
    next.setHours(DAY_START_HOUR);
  }
  return Math.max(1000, next.getTime() - now.getTime());
}

function getSystemTheme(): ThemeMode {
  if (typeof window === 'undefined' || !window.matchMedia) return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function resolveAutoSnapshot(now: Date = new Date()): ThemeSnapshot {
  if (isNightHour(now)) {
    return { theme: 'dark', source: 'auto-night' };
  }
  return { theme: getSystemTheme(), source: 'auto-system' };
}

function readValidOverride(period: string): ThemeMode | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(OVERRIDE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredOverride>;
      if (parsed && parsed.period === period && (parsed.theme === 'light' || parsed.theme === 'dark')) {
        memoryOverride = { theme: parsed.theme, period };
        return parsed.theme;
      }
      localStorage.removeItem(OVERRIDE_KEY);
    }
  } catch {
    // 存储不可用时回退至内存覆盖
  }
  if (memoryOverride && memoryOverride.period === period) {
    return memoryOverride.theme;
  }
  if (memoryOverride && memoryOverride.period !== period) {
    memoryOverride = null;
  }
  return null;
}

function computeCurrentSnapshot(now: Date = new Date()): ThemeSnapshot {
  const period = getThemePeriodKey(now);
  const manual = readValidOverride(period);
  if (manual) {
    return { theme: manual, source: 'manual' };
  }
  return resolveAutoSnapshot(now);
}

function applyThemeToDom(theme: ThemeMode): void {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.toggle('dark', theme === 'dark');
}

function broadcastSnapshot(snap: ThemeSnapshot): void {
  latestSnapshot = snap;
  applyThemeToDom(snap.theme);
  listeners.forEach((fn) => fn(snap));
}

/**
 * 全站昼夜主题 Hook
 * - 默认规则：白昼（06:00~17:59）跟随操作系统浅/深色偏好；晚 18:00 后至次日 06:00 自动切换黑夜模式。
 * - 手动切换：站内点击切换按钮按当前展示主题立即翻转，并在当前昼夜时段内持续保留；跨过 18:00 / 06:00 精准切段自动恢复。
 */
export function useTheme() {
  const [snapshot, setSnapshot] = useState<ThemeSnapshot>(() => {
    const snap = computeCurrentSnapshot();
    latestSnapshot = snap;
    return snap;
  });

  useEffect(() => {
    try {
      localStorage.removeItem(LEGACY_KEY);
    } catch {
      // ignore
    }

    let boundaryTimer: number | null = null;
    const scheduleNextBoundary = () => {
      if (boundaryTimer !== null) window.clearTimeout(boundaryTimer);
      boundaryTimer = window.setTimeout(() => {
        broadcastSnapshot(computeCurrentSnapshot());
        scheduleNextBoundary();
      }, getMsUntilNextBoundary());
    };

    const syncNow = () => {
      broadcastSnapshot(computeCurrentSnapshot());
    };

    listeners.add(setSnapshot);
    syncNow();
    scheduleNextBoundary();

    const mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
    const handleMediaChange = () => syncNow();
    if (mq) {
      if (mq.addEventListener) mq.addEventListener('change', handleMediaChange);
      else mq.addListener(handleMediaChange);
    }

    // 兜底 60 秒轮询（防止系统休眠/改表导致 setTimeout 漂移）
    const clockTimer = window.setInterval(syncNow, 60_000);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncNow();
        scheduleNextBoundary();
      }
    };
    const handleStorage = (e: StorageEvent) => {
      if (e.key === OVERRIDE_KEY) {
        memoryOverride = null;
        syncNow();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('storage', handleStorage);

    return () => {
      listeners.delete(setSnapshot);
      if (boundaryTimer !== null) window.clearTimeout(boundaryTimer);
      window.clearInterval(clockTimer);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('storage', handleStorage);
      if (mq) {
        if (mq.removeEventListener) mq.removeEventListener('change', handleMediaChange);
        else mq.removeListener(handleMediaChange);
      }
    };
  }, []);

  const setTheme = useCallback((next: ThemeMode) => {
    const now = new Date();
    const auto = resolveAutoSnapshot(now);
    const period = getThemePeriodKey(now);
    if (next === auto.theme) {
      memoryOverride = null;
      try {
        localStorage.removeItem(OVERRIDE_KEY);
      } catch {
        // ignore
      }
      broadcastSnapshot(auto);
      return;
    }
    const payload: StoredOverride = { theme: next, period };
    memoryOverride = payload;
    try {
      localStorage.setItem(OVERRIDE_KEY, JSON.stringify(payload));
    } catch {
      // 无痕模式或存储满时继续由 memoryOverride 保持同昼夜段生效
    }
    broadcastSnapshot({ theme: next, source: 'manual' });
  }, []);

  const toggleTheme = useCallback(() => {
    const displayed = (latestSnapshot ?? computeCurrentSnapshot()).theme;
    setTheme(displayed === 'light' ? 'dark' : 'light');
  }, [setTheme]);

  return {
    theme: snapshot.theme,
    source: snapshot.source,
    setTheme,
    toggleTheme,
  };
}
