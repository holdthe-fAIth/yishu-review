import { ALL_SYSTEM_ITEMS, ALL_TOPIC_VIDEOS } from '../data'
import type { FlatSystemItem, FlatTopicVideo } from '../types'

export type SearchHit =
  | { kind: 'system'; item: FlatSystemItem }
  | { kind: 'topic'; video: FlatTopicVideo }

/**
 * 搜索串在第一次搜索时建一次（课程数据是静态的，不会变）：
 * 每条记录把「标题 / 模块 / 科目 / 老师」拼成一个小写串，
 * 之后每次按键只做子串匹配，不再逐字段 toLowerCase。
 */
let systemIndex: string[] | null = null
let topicIndex: string[] | null = null

function buildSystemIndex(): string[] {
  return ALL_SYSTEM_ITEMS.map((item) =>
    `${item.name}\n${item.moduleName}\n${item.subjectName}\n${item.courseName}`.toLowerCase(),
  )
}

function buildTopicIndex(): string[] {
  return ALL_TOPIC_VIDEOS.map((video) =>
    `${video.title}\n${video.topicTitle}\n${video.subjectName}\n${video.courseName}`.toLowerCase(),
  )
}

/**
 * 跨全部科目搜系统课知识点 + 专题视频（先系统课、后专题，组内保持数据原顺序）。
 * 关键词为空时返回空数组；难度筛选与条数上限由调用方决定。
 */
export function searchAll(query: string): SearchHit[] {
  const keyword = query.trim().toLowerCase()
  if (!keyword) return []

  if (!systemIndex) systemIndex = buildSystemIndex()
  if (!topicIndex) topicIndex = buildTopicIndex()

  const hits: SearchHit[] = []
  for (let i = 0; i < ALL_SYSTEM_ITEMS.length; i += 1) {
    if (systemIndex[i].includes(keyword)) hits.push({ kind: 'system', item: ALL_SYSTEM_ITEMS[i] })
  }
  for (let i = 0; i < ALL_TOPIC_VIDEOS.length; i += 1) {
    if (topicIndex[i].includes(keyword)) hits.push({ kind: 'topic', video: ALL_TOPIC_VIDEOS[i] })
  }
  return hits
}
