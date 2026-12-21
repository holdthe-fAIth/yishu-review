/** 秒 → 「约 48 小时」/「约 35 分钟」 */
export function formatHoursLabel(seconds: number): string {
  const minutes = Math.max(0, Math.round(seconds / 60))
  if (minutes <= 0) return '约 0 分钟'
  if (minutes < 60) return `约 ${minutes} 分钟`
  const hours = minutes / 60
  return `约 ${hours >= 100 ? Math.round(hours) : hours.toFixed(1).replace(/\.0$/, '')} 小时`
}

/** 导出文件名用：20261108-1610 */
export function formatStamp(ts: number): string {
  const d = new Date(ts)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`
}

export const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

/** 0..1 → 0..100 整数 */
export const percent = (ratio: number): number => Math.round(clamp(ratio, 0, 1) * 100)

/** 千分位（万） */
export const formatCount = (n: number): string =>
  n >= 10000 ? `${(n / 10000).toFixed(1).replace(/\.0$/, '')}万` : String(n)
