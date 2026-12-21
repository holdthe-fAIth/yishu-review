import { DURATION_BY_KEY, type SubjectView } from '../data'
import { localDateKey } from './history'
import type { DoneEntry, FlatSystemItem, TopicInfo } from '../types'

export interface ModuleStat {
  module: SubjectView['modules'][number]
  /** 原始模块下标（排序后不变，配色 / 展开状态都用它） */
  index: number
  done: number
  total: number
  ratio: number
}

export interface TotalProgress { done: number; total: number; ratio: number; secondsDone: number }

/** 每个模块的完成情况（按 modules 原顺序） */
export function moduleStats(subject: SubjectView, done: Record<string, DoneEntry>): ModuleStat[] {
  return subject.modules.map((module, index) => {
    const items = subject.itemsByModuleId.get(module.id) ?? []
    let doneCount = 0
    for (const item of items) if (done[item.key]) doneCount += 1
    return { module, index, done: doneCount, total: items.length, ratio: items.length === 0 ? 0 : doneCount / items.length }
  })
}

/** 当前课程系统课总进度 */
export function totalSystemProgress(subject: SubjectView, done: Record<string, DoneEntry>): TotalProgress {
  let doneCount = 0, secondsDone = 0
  for (const item of subject.systemItems) {
    if (done[item.key]) {
      doneCount += 1
      secondsDone += item.duration
    }
  }
  return {
    done: doneCount, total: subject.totalKp,
    ratio: subject.totalKp === 0 ? 0 : doneCount / subject.totalKp, secondsDone,
  }
}

/** 按模块顺序第一个没打勾的知识点（「继续复习」目标） */
export const firstUnfinished = (subject: SubjectView, done: Record<string, DoneEntry>): FlatSystemItem | undefined =>
  subject.systemItems.find((item) => !done[item.key])

/** 单个专题合集的完成情况 */
export function topicStat(subject: SubjectView, done: Record<string, DoneEntry>, seasonId: number) {
  const videos = subject.videosBySeasonId.get(seasonId) ?? []
  let doneCount = 0
  for (const video of videos) if (done[video.key]) doneCount += 1
  return { done: doneCount, total: videos.length, ratio: videos.length === 0 ? 0 : doneCount / videos.length }
}

/** 所有科目累计视频时长（已完成视频 duration 之和，秒） */
export function watchedSeconds(done: Record<string, DoneEntry>): number {
  let total = 0
  for (const key in done) total += DURATION_BY_KEY[key] ?? 0
  return total
}

/** 连续打卡天数：按 done.at 的本地日期去重，从今天（或昨天）往前数 */
export function streakDays(done: Record<string, DoneEntry>, now = Date.now()): number {
  const days = new Set<string>()
  for (const key in done) {
    const at = done[key]?.at
    if (at) days.add(localDateKey(at))
  }
  if (days.size === 0) return 0
  const cursor = new Date(now)
  // 今天没打卡时允许从昨天起算，避免一天没学就显示 0
  if (!days.has(localDateKey(cursor.getTime()))) {
    cursor.setDate(cursor.getDate() - 1)
    if (!days.has(localDateKey(cursor.getTime()))) return 0
  }
  let streak = 0
  while (streak < 10000 && days.has(localDateKey(cursor.getTime()))) {
    streak += 1
    cursor.setDate(cursor.getDate() - 1)
  }
  return streak
}

/* ============ 排序：已学完的排到最后（未学内容保持原顺序） ============ */

/** 稳定分区：未完成在前、已完成在后；不需要重排时原样返回 */
function partitionCompleted<T>(list: T[], isCompleted: (item: T) => boolean, enabled: boolean): T[] {
  if (!enabled) return list
  const pending: T[] = [], completed: T[] = []
  for (const item of list) (isCompleted(item) ? completed : pending).push(item)
  return pending.length && completed.length ? [...pending, ...completed] : list
}

export const orderItems = <T extends { key: string }>(items: T[], done: Record<string, DoneEntry>, enabled: boolean): T[] =>
  partitionCompleted(items, (item) => Boolean(done[item.key]), enabled)

export const isModuleComplete = (stat: ModuleStat): boolean => stat.total > 0 && stat.done >= stat.total

export const orderModuleStats = (stats: ModuleStat[], enabled: boolean): ModuleStat[] =>
  partitionCompleted(stats, isModuleComplete, enabled)

export function isTopicComplete(topic: TopicInfo, subject: SubjectView, done: Record<string, DoneEntry>): boolean {
  const videos = subject.videosBySeasonId.get(topic.seasonId) ?? []
  return videos.length > 0 && videos.every((video) => Boolean(done[video.key]))
}

export const orderTopics = <T extends TopicInfo>(
  topics: T[], subject: SubjectView, done: Record<string, DoneEntry>, enabled: boolean,
): T[] => partitionCompleted(topics, (topic) => isTopicComplete(topic, subject, done), enabled)
