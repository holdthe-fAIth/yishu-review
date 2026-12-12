/** 秒 → 「约 48 小时」/「约 35 分钟」 */
export function formatHoursLabel(seconds: number): string {
  const totalMinutes = Math.max(0, Math.round(seconds / 60))
  if (totalMinutes <= 0) return '约 0 分钟'
  if (totalMinutes < 60) return `约 ${totalMinutes} 分钟`
  const hours = totalMinutes / 60
  return `约 ${hours >= 100 ? Math.round(hours) : hours.toFixed(1).replace(/\.0$/, '')} 小时`
}

/** 导出文件名用：20261108-1610 */
export function formatStamp(ts: number): string {
  const d = new Date(ts)
  return (
    `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}` +
    `-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`
  )
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

/** 0..1 → 0..100 整数 */
export function percent(ratio: number): number {
  return Math.round(clamp(ratio, 0, 1) * 100)
}

/** 千分位 */
export function formatCount(n: number): string {
  if (n >= 10000) return `${(n / 10000).toFixed(1).replace(/\.0$/, '')}万`
  return String(n)
}
