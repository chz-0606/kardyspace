import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { toLocalDateIso } from '@/lib/date';
import type { ExifPublic, MaturityLevel } from '@/types/api';

/** 合并 Tailwind v4 类名并自动去重冲突类 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** 格式化日期（自动按东八区归日）为易读中文日期（如 2026 年 12 月 19 日） */
export function formatCnDate(iso?: string | null): string {
  if (!iso) return '';
  const localIso = toLocalDateIso(iso);
  const match = localIso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return iso;
  return `${match[1]} 年 ${Number(match[2])} 月 ${Number(match[3])} 日`;
}

/** 格式化为简短日期码（如 12/19，自动按东八区归日） */
export function formatShortDate(iso?: string | null): string {
  if (!iso) return '';
  const localIso = toLocalDateIso(iso);
  const match = localIso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return iso;
  return `${match[2]}/${match[3]}`;
}

/** 将白名单 EXIF 参数格式化为摄影铭牌一行文字 */
export function formatExifLine(exif: ExifPublic): string {
  return [exif.focal_length, exif.aperture, exif.shutter, exif.iso ? `ISO ${exif.iso}` : '']
    .filter(Boolean)
    .join(' · ');
}

export const MATURITY_META: Record<MaturityLevel, { icon: string; label: string }> = {
  seed: { icon: '🌱', label: '刚记下' },
  growing: { icon: '🌿', label: '整理中' },
  evergreen: { icon: '🌲', label: '已验证' },
};

export const COLOR_TONE_LABELS: Record<string, string> = {
  all: '全部色系',
  warm: '暖橙黄昏',
  blue: '蓝调时刻',
  green: '胶片森绿',
  mono: '黑白光影',
  neutral: '清透中性',
};

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
