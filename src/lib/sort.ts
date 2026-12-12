import type { SubjectView } from '../data'
import type { ModuleStat } from './progress'
import type { DoneEntry, FlatTopicVideo, TopicInfo } from '../types'

/**
 * 排序规则（用户需求 v2）：
 * - 已学完的模块 / 视频自动排到最后
 * - 没学的保持原有顺序（模块顺序 = 复习顺序，绝不重排）
 * 由设置项 `sortCompletedLast` 控制，默认开启。
 *
 * 实现用「一次稳定分区」而不是 sort：同样的结果（未学在前、已学在后、组内原顺序不变），
 * 但每个元素只比较一次，省掉排序的比较器调用和临时数组。
 */

/** 未学在前、已学在后（稳定）；不需要重排时原样返回同一个数组 */
export function orderItems<T extends { key: string }>(
  items: T[],
  done: Record<string, DoneEntry>,
  enabled: boolean,
): T[] {
  if (!enabled) return items
  const pending: T[] = []
  const completed: T[] = []
  for (const item of items) {
    if (done[item.key]) completed.push(item)
    else pending.push(item)
  }
  if (pending.length === 0 || completed.length === 0) return items
  return [...pending, ...completed]
}

/** 模块是否已全部学完 */
export function isModuleComplete(stat: ModuleStat): boolean {
  return stat.total > 0 && stat.done >= stat.total
}

/**
 * 系统课模块列表排序：全部学完的模块排到最后；未学完的保持原始复习顺序。
 * stat.index 仍是原始模块下标，配色 / 展开状态都用它，不受列表排序影响。
 */
export function orderModuleStats(stats: ModuleStat[], enabled: boolean): ModuleStat[] {
  if (!enabled) return stats
  const pending: ModuleStat[] = []
  const completed: ModuleStat[] = []
  for (const stat of stats) {
    if (isModuleComplete(stat)) completed.push(stat)
    else pending.push(stat)
  }
  if (pending.length === 0 || completed.length === 0) return stats
  return [...pending, ...completed]
}

/** 合集内视频：未看在前、已看在后 */
export function orderTopicVideos(
  videos: FlatTopicVideo[],
  done: Record<string, DoneEntry>,
  enabled: boolean,
): FlatTopicVideo[] {
  return orderItems(videos, done, enabled)
}

/** 整个合集都刷完时，合集 tab 也排到最后 */
export function orderTopics<T extends TopicInfo>(
  topics: T[],
  subject: SubjectView,
  done: Record<string, DoneEntry>,
  enabled: boolean,
): T[] {
  if (!enabled) return topics
  const pending: T[] = []
  const completed: T[] = []
  for (const topic of topics) {
    if (isTopicComplete(topic, subject, done)) completed.push(topic)
    else pending.push(topic)
  }
  if (pending.length === 0 || completed.length === 0) return topics
  return [...pending, ...completed]
}

export function isTopicComplete(
  topic: TopicInfo,
  subject: SubjectView,
  done: Record<string, DoneEntry>,
): boolean {
  const videos = subject.videosBySeasonId.get(topic.seasonId) ?? []
  return videos.length > 0 && videos.every((video) => Boolean(done[video.key]))
}
