/** courses.json v4 数据结构：科目 → 多套课程（老师） */
export interface UpInfo { mid: number; name: string; space: string }

export interface SystemItem {
  p?: number // 同一 BV 的分P号（1 基）；独立视频没有分P
  bvid?: string // 自己的 BV；缺省继承模块 / 系统课
  no: number | null
  name: string
  difficulty: string
  level: string
  duration: number // 秒
  durationText: string
  pubdate?: number
}

export interface ModuleInfo { id: string; name: string; count: number; durationMin: number; bvid?: string; items: SystemItem[] }
export interface SystemCourse { id: string; bvid?: string; title: string; subtitle: string; kpCount: number; durationMin: number; modules: ModuleInfo[] }
export interface TopicVideo { bvid: string; title: string; cover: string; duration: number; durationText: string; pubdate?: number; views?: number; partCount?: number }
export interface TopicInfo { id: string; seasonId: number; title: string; count: number; durationMin?: number; videos: TopicVideo[] }
export interface CourseInfo { id: string; name: string; up: UpInfo; systemCourse: SystemCourse; topics: TopicInfo[] }
export interface SubjectInfo { id: string; name: string; courses: CourseInfo[] }
export interface CoursesData { version: 4; generatedAt: string; subjects: SubjectInfo[] }

/** 拍平后的系统课知识点（带科目 / 课程 / 模块 + 存储 key） */
export interface FlatSystemItem extends Omit<SystemItem, 'bvid'> {
  subjectId: string; subjectName: string; courseId: string; courseName: string; bvid: string
  moduleId: string; moduleName: string; moduleIndex: number; key: string
}

export interface FlatTopicVideo extends TopicVideo {
  subjectId: string; subjectName: string; courseId: string; courseName: string
  topicId: string; topicTitle: string; seasonId: number; key: string
}

export type TabKey = 'course' | 'knowledge' | 'mine'
export type ThemeMode = 'light' | 'dark' | 'auto'
export interface DoneEntry { at: number } // 打勾时间戳（毫秒）
export interface PendingItem { key: string; name: string; at: number } // 跳转前埋下的待确认记录

export interface Settings {
  confirmBeforeJump: boolean; returnPrompt: boolean; theme: ThemeMode
  sortCompletedLast: boolean; autoCheckUpdate: boolean; updateUrl: string
  activeSubject: string; activeCourses: Record<string, string>
}

export interface AppState {
  v: 1
  /** 数学 `math:s:${p}`；独立 BV `${subjectId}:s:${bvid}`；专题 `${subjectId}:t:${seasonId}:${bvid}` */
  done: Record<string, DoneEntry>
  pending?: PendingItem
  settings: Settings
}

export interface PlayTarget {
  kind: 'system' | 'topic'; key: string; name: string; bvid: string
  p?: number // 系统课分P号（数据 1 基；深链 0 基换算见 play-links.ts）
  subtitle?: string
}
