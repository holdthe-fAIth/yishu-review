import { ALL_SYSTEM_ITEMS, ALL_TOPIC_VIDEOS } from '../data'
import type { FlatSystemItem, FlatTopicVideo } from '../types'

export type SearchHit =
  | { kind: 'system'; item: FlatSystemItem }
  | { kind: 'topic'; video: FlatTopicVideo }

/** 首次搜索时建一次小写索引（课程数据是静态的），之后每次按键只做子串匹配 */
let systemIndex: string[] | null = null
let topicIndex: string[] | null = null

/** 跨全部科目搜索（先系统课、后专题，组内保持数据原顺序）；筛选与条数上限由调用方决定 */
export function searchAll(query: string): SearchHit[] {
  const keyword = query.trim().toLowerCase()
  if (!keyword) return []
  systemIndex ??= ALL_SYSTEM_ITEMS.map((it) =>
    `${it.name}\n${it.moduleName}\n${it.subjectName}\n${it.courseName}`.toLowerCase(),
  )
  topicIndex ??= ALL_TOPIC_VIDEOS.map((v) =>
    `${v.title}\n${v.topicTitle}\n${v.subjectName}\n${v.courseName}`.toLowerCase(),
  )
  const hits: SearchHit[] = []
  for (let i = 0; i < ALL_SYSTEM_ITEMS.length; i += 1) {
    if (systemIndex[i].includes(keyword)) hits.push({ kind: 'system', item: ALL_SYSTEM_ITEMS[i] })
  }
  for (let i = 0; i < ALL_TOPIC_VIDEOS.length; i += 1) {
    if (topicIndex[i].includes(keyword)) hits.push({ kind: 'topic', video: ALL_TOPIC_VIDEOS[i] })
  }
  return hits
}
