import { DEFAULT_UPDATE_URL } from '../config'
import {
  DATA_GENERATED_AT,
  clearDataOverride,
  hasDataOverride,
  isValidCoursesData,
  saveDataOverride,
} from '../data'
import { isNativeApp } from './bilibili'
import type { CoursesData, Settings } from '../types'

export { clearDataOverride, hasDataOverride }

/** 上次自动检查时间（毫秒），每天最多自动检查一次 */
const LAST_CHECK_KEY = 'yishu-review:last-update-check'
const AUTO_CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000

export type UpdateStatus = 'updated' | 'up-to-date' | 'unavailable' | 'error'

export interface UpdateCheckResult {
  status: UpdateStatus
  message: string
  /** 发现新内容时带回完整数据 */
  remote?: CoursesData
  localGeneratedAt: string
  sourceUrl: string
}

/**
 * 更新源解析：手动设置优先；浏览器 PWA 用同源 data/courses.json；
 * APK 用默认线上 Pages 地址。
 */
export function resolveUpdateUrl(settings: Settings): string {
  const manual = settings.updateUrl.trim()
  if (manual) return manual
  return isNativeApp() ? DEFAULT_UPDATE_URL : 'data/courses.json'
}

/** 拉取并校验远程课程数据 */
async function fetchRemoteCourses(url: string): Promise<CoursesData> {
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), 20_000)
  try {
    const response = await fetch(url, { cache: 'no-store', signal: controller.signal })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const json: unknown = await response.json()
    if (!isValidCoursesData(json)) throw new Error('数据格式不正确（需要 v4 多科目 / 多课程结构）')
    return json
  } finally {
    window.clearTimeout(timer)
  }
}

const timeOf = (iso: string): number => {
  const value = new Date(iso).getTime()
  return Number.isFinite(value) ? value : 0
}

/** 远程数据是否比本地新（按 generatedAt） */
export const isRemoteNewer = (remote: CoursesData): boolean =>
  timeOf(remote.generatedAt) > timeOf(DATA_GENERATED_AT)

/** 检查内容更新（手动入口与启动自动检查共用） */
export async function checkContentUpdate(settings: Settings): Promise<UpdateCheckResult> {
  const sourceUrl = resolveUpdateUrl(settings)
  const base = { localGeneratedAt: DATA_GENERATED_AT, sourceUrl }
  if (!sourceUrl) {
    return {
      ...base,
      status: 'unavailable',
      message: '未配置内容更新源，请到「我的 → 内容更新源」填写数据地址',
    }
  }
  try {
    const remote = await fetchRemoteCourses(sourceUrl)
    if (!isRemoteNewer(remote)) return { ...base, status: 'up-to-date', message: '已是最新内容' }
    return {
      ...base,
      status: 'updated',
      message: `发现新内容（更新于 ${remote.generatedAt.slice(0, 10)}）`,
      remote,
    }
  } catch (error) {
    return { ...base, status: 'error', message: `检查失败：${(error as Error).message}` }
  }
}

/** 应用远程数据（写入 localStorage 覆盖），调用方刷新页面 */
export function applyDataUpdate(remote: CoursesData): void {
  saveDataOverride(remote)
  markUpdateChecked()
}

export function markUpdateChecked(): void {
  try {
    window.localStorage.setItem(LAST_CHECK_KEY, String(Date.now()))
  } catch {
    /* ignore */
  }
}

/** 是否到了自动检查的时间（每天最多一次） */
export function isAutoCheckDue(now = Date.now()): boolean {
  try {
    const last = Number(window.localStorage.getItem(LAST_CHECK_KEY))
    return now - (Number.isFinite(last) ? last : 0) > AUTO_CHECK_INTERVAL_MS
  } catch {
    return true
  }
}
