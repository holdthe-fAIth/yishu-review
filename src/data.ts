import bundledRaw from '../data/courses.json'
import type {
  CourseInfo,
  CoursesData,
  FlatSystemItem,
  FlatTopicVideo,
  ModuleInfo,
  SubjectInfo,
  SystemCourse,
  TopicInfo,
} from './types'

/** 本地覆盖数据的 key（「检查内容更新」下载的新数据存这里，优先于内置数据） */
export const DATA_OVERRIDE_KEY = 'yishu-review:courses:v4'
/** v2 / v3 覆盖数据结构不兼容 v4，读到就清掉，避免 App 用错数据 */
const LEGACY_DATA_OVERRIDE_KEYS = ['yishu-review:courses:v3', 'yishu-review:courses:v2']

/** 校验任意来源的课程数据是否可用（内置 / 远程更新 / localStorage 覆盖） */
export function isValidCoursesData(value: unknown): value is CoursesData {
  if (!value || typeof value !== 'object') return false
  const data = value as Partial<CoursesData>
  if (typeof data.version !== 'number' || data.version < 4) return false
  if (typeof data.generatedAt !== 'string' || !data.generatedAt) return false
  if (!Array.isArray(data.subjects) || data.subjects.length === 0) return false

  const subjectIds = new Set<string>()
  const courseIds = new Set<string>()
  for (const subject of data.subjects) {
    if (!subject || typeof subject !== 'object') return false
    if (typeof subject.id !== 'string' || !subject.id) return false
    if (subjectIds.has(subject.id)) return false
    subjectIds.add(subject.id)
    if (typeof subject.name !== 'string' || !subject.name) return false
    // 每个科目至少 1 套课程
    if (!Array.isArray(subject.courses) || subject.courses.length === 0) return false

    for (const course of subject.courses) {
      if (!course || typeof course !== 'object') return false
      if (typeof course.id !== 'string' || !course.id) return false
      // 课程 id 全局唯一（activeCourses 与搜索按 `${subjectId}:${courseId}` 定位）
      if (courseIds.has(course.id)) return false
      courseIds.add(course.id)
      if (typeof course.name !== 'string' || !course.name) return false
      if (!course.up || typeof course.up !== 'object') return false
      if (typeof course.up.mid !== 'number' || typeof course.up.name !== 'string') return false

      const system = course.systemCourse
      if (!system || typeof system !== 'object') return false
      if (typeof system.id !== 'string' || !Array.isArray(system.modules)) return false
      if (system.modules.length === 0) return false
      for (const module of system.modules) {
        if (!module || typeof module.id !== 'string' || !Array.isArray(module.items)) return false
        if (typeof module.name !== 'string' || typeof module.durationMin !== 'number') return false
        for (const item of module.items) {
          if (typeof item?.p !== 'undefined' && typeof item.p !== 'number') return false
          if (typeof item?.bvid !== 'undefined' && typeof item.bvid !== 'string') return false
          if (typeof item?.name !== 'string' || typeof item?.duration !== 'number') return false
        }
      }

      if (!Array.isArray(course.topics)) return false
      for (const topic of course.topics) {
        if (!topic || typeof topic.seasonId !== 'number' || !Array.isArray(topic.videos)) return false
        if (typeof topic.id !== 'string' || typeof topic.title !== 'string') return false
        for (const video of topic.videos) {
          if (typeof video?.bvid !== 'string' || typeof video?.title !== 'string') return false
          if (typeof video?.duration !== 'number') return false
        }
      }
    }
  }
  return true
}

export function loadDataOverride(): CoursesData | null {
  try {
    // v2/v3 覆盖数据不兼容 v4 结构，清掉避免误用；App 会回退到内置 v4 数据
    for (const key of LEGACY_DATA_OVERRIDE_KEYS) {
      try {
        window.localStorage.removeItem(key)
      } catch {
        // ignore
      }
    }
    const text = window.localStorage.getItem(DATA_OVERRIDE_KEY)
    if (!text) return null
    const parsed: unknown = JSON.parse(text)
    if (!isValidCoursesData(parsed)) {
      window.localStorage.removeItem(DATA_OVERRIDE_KEY)
      return null
    }
    return parsed
  } catch {
    return null
  }
}

export function saveDataOverride(data: CoursesData): void {
  window.localStorage.setItem(DATA_OVERRIDE_KEY, JSON.stringify(data))
}

export function clearDataOverride(): void {
  window.localStorage.removeItem(DATA_OVERRIDE_KEY)
  for (const key of LEGACY_DATA_OVERRIDE_KEYS) {
    try {
      window.localStorage.removeItem(key)
    } catch {
      // ignore
    }
  }
}

export function hasDataOverride(): boolean {
  try {
    return Boolean(window.localStorage.getItem(DATA_OVERRIDE_KEY))
  } catch {
    return false
  }
}

const bundled = bundledRaw as unknown as CoursesData
const override = loadDataOverride()

/** 静态导入的内置课程数据（运行时绝不请求任何 B站接口） */
export const DATA: CoursesData = override ?? bundled
export const DATA_SOURCE: 'bundled' | 'remote' = override ? 'remote' : 'bundled'
export const DATA_VERSION = DATA.version
export const DATA_GENERATED_AT = DATA.generatedAt

export const SUBJECTS: SubjectInfo[] = DATA.subjects
export const SUBJECT_BY_ID: Map<string, SubjectInfo> = new Map(
  SUBJECTS.map((subject) => [subject.id, subject]),
)
export const DEFAULT_SUBJECT_ID = SUBJECTS[0]?.id ?? 'math'
export const TOTAL_SUBJECTS = SUBJECTS.length

/** 科目默认课程（第一套课）id；数据异常时给空串兜底 */
export function defaultCourseId(subjectId: string): string {
  return SUBJECT_BY_ID.get(subjectId)?.courses[0]?.id ?? ''
}

/**
 * 系统课知识点的存储 key（与 v3 完全一致，旧进度不迁移、不丢）：
 * 带分P的（数学）`${subjectId}:s:${p}`；独立 BV 的（物理/语文）`${subjectId}:s:${bvid}`。
 */
export function systemKey(
  subjectId: string,
  item: { bvid: string; p?: number },
  sharedBvid?: string,
): string {
  if (typeof item.p === 'number') {
    return sharedBvid && item.bvid === sharedBvid
      ? `${subjectId}:s:${item.p}`
      : `${subjectId}:s:${item.bvid}:${item.p}`
  }
  return `${subjectId}:s:${item.bvid}`
}

/** 专题视频的存储 key */
export function topicKey(subjectId: string, seasonId: number, bvid: string): string {
  return `${subjectId}:t:${seasonId}:${bvid}`
}

/** B站封面统一走 https，避免 https 页面下混合内容被拦截 */
export function normalizeCover(url: string): string {
  return url.replace(/^http:\/\//, 'https://')
}

/** 一个「科目 × 一套课程」拍平后的全部派生数据（聚合口径都是当前课程） */
export interface SubjectView {
  /** 科目 */
  info: SubjectInfo
  /** 当前老师这套课 */
  course: CourseInfo
  /** 该科目全部课程（顺序即切换顺序） */
  courses: CourseInfo[]
  courseIndex: number
  hasMultipleCourses: boolean
  systemCourse: SystemCourse
  modules: ModuleInfo[]
  topics: TopicInfo[]
  systemItems: FlatSystemItem[]
  topicVideos: FlatTopicVideo[]
  itemByKey: Map<string, FlatSystemItem>
  videoByKey: Map<string, FlatTopicVideo>
  topicById: Map<string, TopicInfo>
  /** 模块 id → 该模块的知识点（模块 id 唯一，由 verify:data 保证） */
  itemsByModuleId: Map<string, FlatSystemItem[]>
  /** 合集 id → 该合集的视频（省掉渲染时反复 filter 整个 course） */
  videosByTopicId: Map<string, FlatTopicVideo[]>
  /** seasonId → 该合集的视频（seasonId 唯一，由 verify:data 保证） */
  videosBySeasonId: Map<number, FlatTopicVideo[]>
  totalKp: number
  totalModules: number
  totalTopics: number
  totalTopicVideos: number
  totalSystemSeconds: number
}

function buildCourseView(
  info: SubjectInfo,
  course: CourseInfo,
  courseIndex: number,
): SubjectView {
  const systemCourse = course.systemCourse
  const sharedBvid = systemCourse.bvid

  const systemItems: FlatSystemItem[] = []
  const itemsByModuleId = new Map<string, FlatSystemItem[]>()
  systemCourse.modules.forEach((module, moduleIndex) => {
    const moduleBvid = module.bvid ?? sharedBvid
    const items = module.items.map((item) => {
      const bvid = item.bvid ?? moduleBvid ?? ''
      return {
        ...item,
        subjectId: info.id,
        subjectName: info.name,
        courseId: course.id,
        courseName: course.name,
        bvid,
        moduleId: module.id,
        moduleName: module.name,
        moduleIndex,
        key: systemKey(info.id, { bvid, p: item.p }, sharedBvid),
      }
    })
    itemsByModuleId.set(module.id, items)
    for (const item of items) systemItems.push(item)
  })

  const topicVideos: FlatTopicVideo[] = []
  const videosByTopicId = new Map<string, FlatTopicVideo[]>()
  const videosBySeasonId = new Map<number, FlatTopicVideo[]>()
  for (const topic of course.topics) {
    const videos = topic.videos.map((video) => ({
      ...video,
      cover: normalizeCover(video.cover),
      subjectId: info.id,
      subjectName: info.name,
      courseId: course.id,
      courseName: course.name,
      topicId: topic.id,
      topicTitle: topic.title,
      seasonId: topic.seasonId,
      key: topicKey(info.id, topic.seasonId, video.bvid),
    }))
    videosByTopicId.set(topic.id, videos)
    videosBySeasonId.set(topic.seasonId, videos)
    for (const video of videos) topicVideos.push(video)
  }

  const totalSystemSeconds = systemItems.reduce((sum, item) => sum + item.duration, 0)

  return {
    info,
    course,
    courses: info.courses,
    courseIndex,
    hasMultipleCourses: info.courses.length > 1,
    systemCourse,
    modules: systemCourse.modules,
    topics: course.topics,
    systemItems,
    topicVideos,
    itemByKey: new Map(systemItems.map((item) => [item.key, item])),
    videoByKey: new Map(topicVideos.map((video) => [video.key, video])),
    topicById: new Map(course.topics.map((topic) => [topic.id, topic])),
    itemsByModuleId,
    videosByTopicId,
    videosBySeasonId,
    totalKp: systemItems.length,
    totalModules: systemCourse.modules.length,
    totalTopics: course.topics.length,
    totalTopicVideos: topicVideos.length,
    totalSystemSeconds,
  }
}

/**
 * 所有「科目 × 课程」视图拍平（搜索 / 全量统计聚合用）。
 * 注意：不是「每个科目一个」，需要科目列表时用 `SUBJECTS` / `SUBJECT_SUMMARIES`。
 */
export const SUBJECT_VIEWS: SubjectView[] = SUBJECTS.flatMap((subject) =>
  subject.courses.map((course, courseIndex) => buildCourseView(subject, course, courseIndex)),
)

/** `${subjectId}:${courseId}` → 课程视图 */
export const COURSE_VIEW_BY_KEY: Map<string, SubjectView> = new Map(
  SUBJECT_VIEWS.map((view) => [`${view.info.id}:${view.course.id}`, view]),
)

/** 科目 → 该科目第一套课的视图（未记录课程 / 课程失效时的兜底） */
export const SUBJECT_VIEW_BY_ID: Map<string, SubjectView> = new Map(
  SUBJECT_VIEWS.filter((view) => view.courseIndex === 0).map((view) => [view.info.id, view]),
)

/**
 * 按 id 取「科目 × 课程」视图：
 * 科目 id 缺失 / 失效 → 第一个科目；课程 id 缺失 / 失效 → 该科目第一套课。
 */
export function getSubject(subjectId?: string, courseId?: string): SubjectView {
  const subject = subjectId ? SUBJECT_BY_ID.get(subjectId) : undefined
  const target = subject ?? SUBJECTS[0]
  const course =
    (courseId ? target.courses.find((item) => item.id === courseId) : undefined) ??
    target.courses[0]
  return COURSE_VIEW_BY_KEY.get(`${target.id}:${course.id}`) ?? SUBJECT_VIEWS[0]
}

/** 按 `${subjectId}:${courseId}` 精确取课程视图；没有时返回 undefined */
export function getCourseView(subjectId: string, courseId: string): SubjectView | undefined {
  return COURSE_VIEW_BY_KEY.get(`${subjectId}:${courseId}`)
}

/** 科目聚合统计（跨该科目全部课程求和），我的页「关于」用 */
export interface SubjectSummary {
  info: SubjectInfo
  courses: CourseInfo[]
  totalKp: number
  totalModules: number
  totalTopics: number
  totalTopicVideos: number
  totalSystemSeconds: number
}

export const SUBJECT_SUMMARIES: SubjectSummary[] = SUBJECTS.map((info) => {
  const views = SUBJECT_VIEWS.filter((view) => view.info.id === info.id)
  return {
    info,
    courses: info.courses,
    totalKp: views.reduce((sum, view) => sum + view.totalKp, 0),
    totalModules: views.reduce((sum, view) => sum + view.totalModules, 0),
    totalTopics: views.reduce((sum, view) => sum + view.totalTopics, 0),
    totalTopicVideos: views.reduce((sum, view) => sum + view.totalTopicVideos, 0),
    totalSystemSeconds: views.reduce((sum, view) => sum + view.totalSystemSeconds, 0),
  }
})

export const SUBJECT_SUMMARY_BY_ID: Map<string, SubjectSummary> = new Map(
  SUBJECT_SUMMARIES.map((summary) => [summary.info.id, summary]),
)

export const ALL_SYSTEM_ITEMS: FlatSystemItem[] = SUBJECT_VIEWS.flatMap(
  (subject) => subject.systemItems,
)
export const ALL_TOPIC_VIDEOS: FlatTopicVideo[] = SUBJECT_VIEWS.flatMap(
  (subject) => subject.topicVideos,
)
export const ALL_MODULES: ModuleInfo[] = SUBJECT_VIEWS.flatMap((subject) => subject.modules)

export const TOTAL_KP = ALL_SYSTEM_ITEMS.length
export const TOTAL_MODULES = ALL_MODULES.length
export const TOTAL_TOPICS = SUBJECT_VIEWS.reduce((sum, subject) => sum + subject.totalTopics, 0)
export const TOTAL_TOPIC_VIDEOS = ALL_TOPIC_VIDEOS.length
export const TOTAL_SYSTEM_SECONDS = ALL_SYSTEM_ITEMS.reduce(
  (sum, item) => sum + item.duration,
  0,
)

/** 供「学习日历」等场景按 key 反查名称/时长 */
export const SYSTEM_ITEM_BY_KEY: Map<string, FlatSystemItem> = new Map(
  ALL_SYSTEM_ITEMS.map((item) => [item.key, item]),
)
export const TOPIC_VIDEO_BY_KEY: Map<string, FlatTopicVideo> = new Map(
  ALL_TOPIC_VIDEOS.map((video) => [video.key, video]),
)

/** 所有可打勾 key → 视频时长（秒），用于「累计视频时长」统计 */
export const DURATION_BY_KEY: Record<string, number> = Object.fromEntries([
  ...ALL_SYSTEM_ITEMS.map((it) => [it.key, it.duration] as const),
  ...ALL_TOPIC_VIDEOS.map((v) => [v.key, v.duration] as const),
])

export const ALL_TRACKABLE_KEYS: string[] = Object.keys(DURATION_BY_KEY)

/* ============ 发布时间工具 ============ */

/** Unix 秒 → 2023-08-25 */
export function formatPubdate(unixSeconds?: number): string {
  if (!unixSeconds || unixSeconds <= 0) return ''
  const date = new Date(unixSeconds * 1000)
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** Unix 秒 → 「3 年前」「8 个月前」「今年」 */
export function pubdateRelative(unixSeconds?: number, now = Date.now()): string {
  if (!unixSeconds || unixSeconds <= 0) return ''
  const days = (now - unixSeconds * 1000) / 86_400_000
  if (days < 0) return '刚发布'
  if (days < 60) return `${Math.max(1, Math.round(days))} 天前`
  if (days < 365) return `${Math.round(days / 30)} 个月前`
  const years = days / 365
  return `${years >= 10 ? Math.round(years) : years.toFixed(1).replace(/\.0$/, '')} 年前`
}

/** 是否「老视频」（超过 2 年），用于卡片上做颜色提示 */
export function isStaleVideo(unixSeconds?: number, now = Date.now()): boolean {
  if (!unixSeconds || unixSeconds <= 0) return false
  return now - unixSeconds * 1000 > 730 * 86_400_000
}

/* ============ 模块主题色（系统课自绘封面） ============ */

const GOLDEN_ANGLE = 137.508

export interface GradientPair {
  from: string
  to: string
}

export function moduleColor(index: number): GradientPair {
  const hue = Math.round((205 + index * GOLDEN_ANGLE) % 360)
  const hue2 = (hue + 34) % 360
  return {
    from: `hsl(${hue} 68% 58%)`,
    to: `hsl(${hue2} 74% 42%)`,
  }
}

/** 模块名首字，用于自绘封面 */
export function moduleChar(name: string): string {
  return name.trim().charAt(0) || '数'
}

/** 专题封面的兜底渐变 */
export const TOPIC_FALLBACK_GRADIENTS: GradientPair[] = [
  { from: 'hsl(346 72% 60%)', to: 'hsl(320 70% 44%)' },
  { from: 'hsl(202 74% 55%)', to: 'hsl(220 72% 42%)' },
  { from: 'hsl(268 62% 60%)', to: 'hsl(292 66% 44%)' },
  { from: 'hsl(24 78% 58%)', to: 'hsl(8 72% 46%)' },
  { from: 'hsl(152 58% 50%)', to: 'hsl(172 64% 38%)' },
  { from: 'hsl(44 76% 56%)', to: 'hsl(28 78% 46%)' },
]

export function topicGradient(index: number): GradientPair {
  return TOPIC_FALLBACK_GRADIENTS[index % TOPIC_FALLBACK_GRADIENTS.length]
}
