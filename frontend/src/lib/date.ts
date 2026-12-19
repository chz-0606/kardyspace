/**
 * 统一东八区（Asia/Shanghai）日期与热力图工具
 * ------------------------------------------------------------
 * 避免直接 `.slice(0, 10)` 截取 UTC ISO 导致北京时间凌晨记录错归前一天的问题。
 */

const TZ = 'Asia/Shanghai';

export function getTodayIso(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const m = parts.find((p) => p.type === 'month')?.value ?? '12';
  const d = parts.find((p) => p.type === 'day')?.value ?? '19';
  return `${y}-${m}-${d}`;
}

export function getTodayParts(): { year: number; month: number; day: number; iso: string } {
  const iso = getTodayIso();
  const [y, m, d] = iso.split('-').map(Number);
  return { year: y, month: m, day: d, iso };
}

/** 将后端 UTC 时间戳或 YYYY-MM-DD 安全转换为东八区 YYYY-MM-DD */
export function toLocalDateIso(value: string | null | undefined): string {
  if (!value) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value.slice(0, 10);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const y = parts.find((p) => p.type === 'year')?.value ?? value.slice(0, 4);
  const m = parts.find((p) => p.type === 'month')?.value ?? value.slice(5, 7);
  const d = parts.find((p) => p.type === 'day')?.value ?? value.slice(8, 10);
  return `${y}-${m}-${d}`;
}

/** 计算两个 YYYY-MM-DD 之间的自然日差值（target - base） */
export function diffCalendarDays(baseIso: string, targetIso: string): number {
  const [by, bm, bd] = baseIso.slice(0, 10).split('-').map(Number);
  const [ty, tm, td] = targetIso.slice(0, 10).split('-').map(Number);
  const b = Date.UTC(by, bm - 1, bd);
  const t = Date.UTC(ty, tm - 1, td);
  return Math.round((t - b) / 86400_000);
}

/** 偏移指定天数返回 YYYY-MM-DD */
export function addCalendarDays(iso: string, delta: number): string {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

/** 获取指定日期所在周一到周日的 7 天日期数组 */
export function getWeekDays(anchorIso: string): { iso: string; day: number; weekdayLabel: string }[] {
  const [y, m, d] = anchorIso.slice(0, 10).split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const mondayOffset = (dt.getUTCDay() + 6) % 7; // 周一 = 0
  const labels = ['一', '二', '三', '四', '五', '六', '日'];
  return labels.map((weekdayLabel, idx) => {
    const iso = addCalendarDays(anchorIso, idx - mondayOffset);
    return { iso, day: Number(iso.slice(8, 10)), weekdayLabel };
  });
}

/**
 * 将后端稀疏热力图补齐为严格连续、按周一至周日对齐的完整格子序列
 */
export function buildContinuousHeatmap(
  sparse: { date: string; count: number }[],
  endIso: string,
  weeks: number,
): { date: string; count: number }[] {
  const map = new Map(sparse.map((item) => [item.date.slice(0, 10), item.count]));
  const [y, m, d] = endIso.slice(0, 10).split('-').map(Number);
  const endDt = new Date(Date.UTC(y, m - 1, d));
  // 补齐到本周周日，确保 7 行矩阵每一列严格对应周一~周日
  const weekday = (endDt.getUTCDay() + 6) % 7;
  const sundayIso = addCalendarDays(endIso, 6 - weekday);
  const totalDays = weeks * 7;
  const startIso = addCalendarDays(sundayIso, -(totalDays - 1));
  const result: { date: string; count: number }[] = [];
  for (let i = 0; i < totalDays; i += 1) {
    const iso = addCalendarDays(startIso, i);
    result.push({ date: iso, count: map.get(iso) ?? 0 });
  }
  return result;
}

/** 格式化 UTC ISO 时间戳为东八区 YYYY-MM-DD HH:mm */
export function formatCnDateTime(value: string | null | undefined): string {
  if (!value) return '';
  const dt = new Date(value);
  if (Number.isNaN(dt.getTime())) return value;
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(dt);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '00';
  return `${get('year')}-${get('month')}-${get('day')} ${get('hour')}:${get('minute')}`;
}

/** 格式化自然日倒计时文案 */
export function formatCountdownLabel(daysLeft: number): string {
  if (daysLeft === 0) return '就是今天';
  if (daysLeft > 0) return `还有 ${daysLeft} 天`;
  return `已过 ${Math.abs(daysLeft)} 天`;
}
