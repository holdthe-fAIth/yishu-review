import { DURATION_BY_KEY, SYSTEM_ITEM_BY_KEY, TOPIC_VIDEO_BY_KEY } from '../data'
import type { DoneEntry } from '../types'

/** 一条学习记录 = 一个已打勾的知识点 / 专题视频 */
export interface StudyRecord {
  key: string; name: string; groupName: string
  subjectId: string; subjectName: string; courseName: string
  kind: 'system' | 'topic'; at: number
  /** 本地日期 YYYY-MM-DD */
  dateKey: string; duration: number; durationText: string
}

const pad2 = (n: number) => String(n).padStart(2, '0')
const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

/** 本地日期 YYYY-MM-DD */
export function localDateKey(ts: number): string {
  const d = new Date(ts)
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
}

export function formatRecordTime(ts: number): string {
  const d = new Date(ts)
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`
}

/** 把 done 转成按时间倒序的学习记录列表 */
export function buildStudyRecords(done: Record<string, DoneEntry>): StudyRecord[] {
  const records: StudyRecord[] = []
  for (const [key, entry] of Object.entries(done)) {
    if (!entry?.at) continue
    const base = { key, at: entry.at, dateKey: localDateKey(entry.at) }
    const sys = SYSTEM_ITEM_BY_KEY.get(key)
    if (sys) {
      records.push({
        ...base, kind: 'system', name: sys.name, groupName: sys.moduleName,
        subjectId: sys.subjectId, subjectName: sys.subjectName, courseName: sys.courseName,
        duration: sys.duration, durationText: sys.durationText,
      })
      continue
    }
    const topic = TOPIC_VIDEO_BY_KEY.get(key)
    if (topic) {
      records.push({
        ...base, kind: 'topic', name: topic.title, groupName: topic.topicTitle,
        subjectId: topic.subjectId, subjectName: topic.subjectName, courseName: topic.courseName,
        duration: topic.duration, durationText: topic.durationText,
      })
    }
  }
  return records.sort((a, b) => b.at - a.at)
}

export interface StudyDay { date: string; label: string; count: number; seconds: number; records: StudyRecord[] }

/** 按天分组（从近到远） */
export function groupRecordsByDay(records: StudyRecord[]): StudyDay[] {
  const map = new Map<string, StudyDay>()
  for (const record of records) {
    let day = map.get(record.dateKey)
    if (!day) {
      const d = new Date(record.at)
      day = {
        date: record.dateKey, label: `${d.getMonth() + 1}月${d.getDate()}日 · ${WEEKDAYS[d.getDay()]}`,
        count: 0, seconds: 0, records: [],
      }
      map.set(record.dateKey, day)
    }
    day.count += 1
    day.seconds += record.duration
    day.records.push(record)
  }
  return [...map.values()].sort((a, b) => (a.date < b.date ? 1 : -1))
}

/* ============ 学习日历 ============ */

export interface CalendarCell {
  date: string; day: number; month: number; year: number
  count: number; seconds: number; isToday: boolean; isCurrentMonth: boolean; isFuture: boolean
}

export interface MonthCalendar {
  year: number; month: number; label: string
  /** 42 格（6 行 × 7 列，周一起始，前后月补位） */
  cells: CalendarCell[]
  studyDays: number; studyCount: number; studySeconds: number
}

function dayStats(done: Record<string, DoneEntry>): Map<string, { count: number; seconds: number }> {
  const stats = new Map<string, { count: number; seconds: number }>()
  for (const [key, entry] of Object.entries(done)) {
    if (!entry?.at) continue
    const date = localDateKey(entry.at)
    const stat = stats.get(date) ?? { count: 0, seconds: 0 }
    stat.count += 1
    stat.seconds += DURATION_BY_KEY[key] ?? 0
    stats.set(date, stat)
  }
  return stats
}

export function buildMonthCalendar(done: Record<string, DoneEntry>, year: number, month: number, now = Date.now()): MonthCalendar {
  const stats = dayStats(done)
  const todayKey = localDateKey(now)
  const first = new Date(year, month - 1, 1)
  first.setHours(0, 0, 0, 0)
  const start = new Date(first.getTime() - ((first.getDay() + 6) % 7) * 86_400_000)
  const cells: CalendarCell[] = []
  let studyDays = 0, studyCount = 0, studySeconds = 0
  for (let i = 0; i < 42; i += 1) {
    const day = new Date(start.getTime() + i * 86_400_000)
    const date = localDateKey(day.getTime())
    const stat = stats.get(date) ?? { count: 0, seconds: 0 }
    const isCurrentMonth = day.getMonth() === month - 1
    if (isCurrentMonth) {
      if (stat.count > 0) studyDays += 1
      studyCount += stat.count
      studySeconds += stat.seconds
    }
    cells.push({
      date, day: day.getDate(), month: day.getMonth() + 1, year: day.getFullYear(),
      count: stat.count, seconds: stat.seconds, isToday: date === todayKey, isCurrentMonth, isFuture: date > todayKey,
    })
  }
  return { year, month, label: `${year}年${month}月`, cells, studyDays, studyCount, studySeconds }
}

/** 月份加减 */
export function shiftMonth(year: number, month: number, delta: number): { year: number; month: number } {
  const d = new Date(year, month - 1 + delta, 1)
  return { year: d.getFullYear(), month: d.getMonth() + 1 }
}

/** YYYY-MM-DD → 「11月14日 · 周六」 */
export function formatDayTitle(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  const value = new Date(y, m - 1, d)
  return `${value.getMonth() + 1}月${value.getDate()}日 · ${WEEKDAYS[value.getDay()]}`
}

export const recordsForDate = (records: StudyRecord[], date: string): StudyRecord[] =>
  records.filter((record) => record.dateKey === date)
