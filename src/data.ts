import bundledRaw from '../data/courses.json'
import type { CourseInfo, CoursesData, FlatSystemItem, FlatTopicVideo, ModuleInfo, SubjectInfo, TopicInfo } from './types'

/** 在线更新数据存在这里（优先于内置数据） */
const DATA_OVERRIDE_KEY = 'yishu-review:courses:v4'
/** v2/v3 覆盖数据与 v4 结构不兼容，读到就清掉 */
const LEGACY_OVERRIDE_KEYS = ['yishu-review:courses:v3', 'yishu-review:courses:v2']

type Dict = Record<string, unknown>
const isDict = (v: unknown): v is Dict => typeof v === 'object' && v !== null
const nonEmpty = (v: unknown): v is string => typeof v === 'string' && v.length > 0

/** 校验任意来源的课程数据（内置 / 远程更新 / localStorage 覆盖） */
export function isValidCoursesData(value: unknown): value is CoursesData {
  if (!isDict(value) || typeof value.version !== 'number' || value.version < 4) return false
  if (!nonEmpty(value.generatedAt) || !Array.isArray(value.subjects) || !value.subjects.length) return false
  const subjectIds = new Set<string>(), courseIds = new Set<string>()
  for (const s of value.subjects) {
    if (!isDict(s) || !nonEmpty(s.id) || subjectIds.has(s.id) || !nonEmpty(s.name)) return false
    if (!Array.isArray(s.courses) || !s.courses.length) return false
    subjectIds.add(s.id)
    for (const c of s.courses) {
      if (!isDict(c) || !nonEmpty(c.id) || courseIds.has(c.id) || !nonEmpty(c.name)) return false
      courseIds.add(c.id)
      if (!isDict(c.up) || typeof c.up.mid !== 'number' || typeof c.up.name !== 'string') return false
      const sys = c.systemCourse
      if (!isDict(sys) || !nonEmpty(sys.id) || !Array.isArray(sys.modules) || !sys.modules.length) return false
      for (const m of sys.modules) {
        if (!isDict(m) || !nonEmpty(m.id) || !nonEmpty(m.name) || typeof m.durationMin !== 'number') return false
        if (!Array.isArray(m.items)) return false
        for (const it of m.items) {
          if (!isDict(it) || !nonEmpty(it.name) || typeof it.duration !== 'number') return false
          if (it.p !== undefined && typeof it.p !== 'number') return false
          if (it.bvid !== undefined && typeof it.bvid !== 'string') return false
        }
      }
      if (!Array.isArray(c.topics)) return false
      for (const t of c.topics) {
        if (!isDict(t) || !nonEmpty(t.id) || !nonEmpty(t.title) || typeof t.seasonId !== 'number') return false
        if (!Array.isArray(t.videos)) return false
        for (const v of t.videos) {
          if (!isDict(v) || !nonEmpty(v.bvid) || !nonEmpty(v.title) || typeof v.duration !== 'number') return false
        }
      }
    }
  }
  return true
}

function dropLegacyOverrides(): void {
  for (const key of LEGACY_OVERRIDE_KEYS) {
    try { window.localStorage.removeItem(key) } catch { /* 隐私模式下忽略 */ }
  }
}

export function loadDataOverride(): CoursesData | null {
  try {
    dropLegacyOverrides()
    const text = window.localStorage.getItem(DATA_OVERRIDE_KEY)
    if (!text) return null
    const parsed: unknown = JSON.parse(text)
    if (isValidCoursesData(parsed)) return parsed
    window.localStorage.removeItem(DATA_OVERRIDE_KEY)
  } catch { /* 坏数据回退内置 */ }
  return null
}

export function saveDataOverride(data: CoursesData): void {
  window.localStorage.setItem(DATA_OVERRIDE_KEY, JSON.stringify(data))
}

export function clearDataOverride(): void {
  window.localStorage.removeItem(DATA_OVERRIDE_KEY)
  dropLegacyOverrides()
}

export function hasDataOverride(): boolean {
  try { return Boolean(window.localStorage.getItem(DATA_OVERRIDE_KEY)) } catch { return false }
}

const bundled = bundledRaw as unknown as CoursesData
const override = loadDataOverride()

/** 静态导入的内置课程数据（运行时绝不请求任何 B站接口） */
export const DATA: CoursesData = override ?? bundled
export const DATA_SOURCE: 'bundled' | 'remote' = override ? 'remote' : 'bundled'
export const DATA_VERSION = DATA.version
export const DATA_GENERATED_AT = DATA.generatedAt
export const SUBJECTS: SubjectInfo[] = DATA.subjects
const SUBJECT_BY_ID = new Map(SUBJECTS.map((subject) => [subject.id, subject]))

/**
 * 系统课知识点 key（与 v3 兼容，旧进度不丢）：
 * 带分P的（数学）`${subjectId}:s:${p}`；独立 BV 的（物理/语文）`${subjectId}:s:${bvid}`。
 */
function systemKey(subjectId: string, item: { bvid: string; p?: number }, sharedBvid?: string): string {
  if (typeof item.p !== 'number') return `${subjectId}:s:${item.bvid}`
  return sharedBvid && item.bvid === sharedBvid ? `${subjectId}:s:${item.p}` : `${subjectId}:s:${item.bvid}:${item.p}`
}

/** 一个「科目 × 一套课程」拍平后的派生视图（所有聚合口径都是当前课程） */
export interface SubjectView {
  info: SubjectInfo; course: CourseInfo; courses: CourseInfo[]
  modules: ModuleInfo[]; topics: TopicInfo[]
  systemItems: FlatSystemItem[]; topicVideos: FlatTopicVideo[]
  topicById: Map<string, TopicInfo>
  /** 模块 id → 该模块知识点（避免渲染时反复 filter） */
  itemsByModuleId: Map<string, FlatSystemItem[]>
  videosByTopicId: Map<string, FlatTopicVideo[]>
  videosBySeasonId: Map<number, FlatTopicVideo[]>
  totalKp: number; totalModules: number; totalTopics: number
}

function buildCourseView(info: SubjectInfo, course: CourseInfo): SubjectView {
  const sharedBvid = course.systemCourse.bvid
  const systemItems: FlatSystemItem[] = []
  const itemsByModuleId = new Map<string, FlatSystemItem[]>()
  course.systemCourse.modules.forEach((module, moduleIndex) => {
    const moduleBvid = module.bvid ?? sharedBvid
    const items = module.items.map((item) => {
      const bvid = item.bvid ?? moduleBvid ?? ''
      return {
        ...item, subjectId: info.id, subjectName: info.name, courseId: course.id, courseName: course.name,
        bvid, moduleId: module.id, moduleName: module.name, moduleIndex,
        key: systemKey(info.id, { bvid, p: item.p }, sharedBvid),
      }
    })
    itemsByModuleId.set(module.id, items)
    systemItems.push(...items)
  })

  const topicVideos: FlatTopicVideo[] = []
  const videosByTopicId = new Map<string, FlatTopicVideo[]>()
  const videosBySeasonId = new Map<number, FlatTopicVideo[]>()
  for (const topic of course.topics) {
    const videos = topic.videos.map((video) => ({
      ...video, cover: video.cover.replace(/^http:\/\//, 'https://'),
      subjectId: info.id, subjectName: info.name, courseId: course.id, courseName: course.name,
      topicId: topic.id, topicTitle: topic.title, seasonId: topic.seasonId,
      key: `${info.id}:t:${topic.seasonId}:${video.bvid}`,
    }))
    videosByTopicId.set(topic.id, videos)
    videosBySeasonId.set(topic.seasonId, videos)
    topicVideos.push(...videos)
  }

  return {
    info, course, courses: info.courses, modules: course.systemCourse.modules, topics: course.topics,
    systemItems, topicVideos, topicById: new Map(course.topics.map((topic) => [topic.id, topic])),
    itemsByModuleId, videosByTopicId, videosBySeasonId,
    totalKp: systemItems.length, totalModules: course.systemCourse.modules.length, totalTopics: course.topics.length,
  }
}

/** 所有「科目 × 课程」视图（搜索 / 全量统计用） */
export const SUBJECT_VIEWS: SubjectView[] = SUBJECTS.flatMap((subject) =>
  subject.courses.map((course) => buildCourseView(subject, course)),
)

/** `${subjectId}:${courseId}` → 课程视图 */
export const COURSE_VIEW_BY_KEY = new Map(SUBJECT_VIEWS.map((view) => [`${view.info.id}:${view.course.id}`, view]))

/** 按 id 取「科目 × 课程」视图：缺失 / 失效时回退到第一个科目 / 该科目第一套课 */
export function getSubject(subjectId?: string, courseId?: string): SubjectView {
  const target = (subjectId && SUBJECT_BY_ID.get(subjectId)) || SUBJECTS[0]
  const course = (courseId && target.courses.find((item) => item.id === courseId)) || target.courses[0]
  return COURSE_VIEW_BY_KEY.get(`${target.id}:${course.id}`) ?? SUBJECT_VIEWS[0]
}

/** 科目聚合统计（跨该科目全部课程求和） */
export const SUBJECT_SUMMARIES = SUBJECTS.map((info) => {
  const views = SUBJECT_VIEWS.filter((view) => view.info.id === info.id)
  return {
    info, courses: info.courses,
    totalKp: views.reduce((sum, view) => sum + view.totalKp, 0),
    totalModules: views.reduce((sum, view) => sum + view.totalModules, 0),
  }
})

export const ALL_SYSTEM_ITEMS: FlatSystemItem[] = SUBJECT_VIEWS.flatMap((v) => v.systemItems)
export const ALL_TOPIC_VIDEOS: FlatTopicVideo[] = SUBJECT_VIEWS.flatMap((v) => v.topicVideos)
export const TOTAL_KP = ALL_SYSTEM_ITEMS.length
export const TOTAL_TOPICS = SUBJECT_VIEWS.reduce((sum, v) => sum + v.totalTopics, 0)
export const TOTAL_TOPIC_VIDEOS = ALL_TOPIC_VIDEOS.length
export const SYSTEM_ITEM_BY_KEY = new Map(ALL_SYSTEM_ITEMS.map((item) => [item.key, item]))
export const TOPIC_VIDEO_BY_KEY = new Map(ALL_TOPIC_VIDEOS.map((video) => [video.key, video]))

/** 所有可打勾 key → 视频时长（秒），用于「累计时长」统计 */
export const DURATION_BY_KEY: Record<string, number> = Object.fromEntries([
  ...ALL_SYSTEM_ITEMS.map((it) => [it.key, it.duration] as const),
  ...ALL_TOPIC_VIDEOS.map((v) => [v.key, v.duration] as const),
])

/* ============ 发布时间 / 封面工具 ============ */

/** Unix 秒 → 2023-08-25 */
export function formatPubdate(unixSeconds?: number): string {
  if (!unixSeconds || unixSeconds <= 0) return ''
  const d = new Date(unixSeconds * 1000)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Unix 秒 → 「3 年前」「8 个月前」 */
export function pubdateRelative(unixSeconds?: number, now = Date.now()): string {
  if (!unixSeconds || unixSeconds <= 0) return ''
  const days = (now - unixSeconds * 1000) / 86_400_000
  if (days < 0) return '刚发布'
  if (days < 60) return `${Math.max(1, Math.round(days))} 天前`
  if (days < 365) return `${Math.round(days / 30)} 个月前`
  const years = days / 365
  return `${years >= 10 ? Math.round(years) : years.toFixed(1).replace(/\.0$/, '')} 年前`
}

/** 是否「老视频」（超过 2 年） */
export function isStaleVideo(unixSeconds?: number, now = Date.now()): boolean {
  return Boolean(unixSeconds && unixSeconds > 0 && now - unixSeconds * 1000 > 730 * 86_400_000)
}

export interface GradientPair { from: string; to: string }

/** 系统课模块封面主题色（按模块原始下标取，排序后不跟着变） */
export function moduleColor(index: number): GradientPair {
  const hue = Math.round((205 + index * 137.508) % 360)
  return { from: `hsl(${hue} 68% 58%)`, to: `hsl(${(hue + 34) % 360} 74% 42%)` }
}

export const moduleChar = (name: string): string => name.trim().charAt(0) || '数'

const TOPIC_GRADIENTS: GradientPair[] = [
  { from: 'hsl(346 72% 60%)', to: 'hsl(320 70% 44%)' },
  { from: 'hsl(202 74% 55%)', to: 'hsl(220 72% 42%)' },
  { from: 'hsl(268 62% 60%)', to: 'hsl(292 66% 44%)' },
  { from: 'hsl(24 78% 58%)', to: 'hsl(8 72% 46%)' },
  { from: 'hsl(152 58% 50%)', to: 'hsl(172 64% 38%)' },
  { from: 'hsl(44 76% 56%)', to: 'hsl(28 78% 46%)' },
]

export const topicGradient = (index: number): GradientPair => TOPIC_GRADIENTS[index % TOPIC_GRADIENTS.length]
