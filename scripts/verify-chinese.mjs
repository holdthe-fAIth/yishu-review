#!/usr/bin/env node
/**
 * 校验 data/chinese-subject.json 是否符合 v4 契约（chinese 科目），并与 data/chinese-raw.json 交叉核对。
 *
 * 用法：node scripts/verify-chinese.mjs
 * 全部通过时退出码 0；有失败项时退出码 1 并打印明细。
 */
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '..')
const SUBJECT_PATH = join(root, 'data', 'chinese-subject.json')
const RAW_PATH = join(root, 'data', 'chinese-raw.json')

const EXPECTED_UPS = {
  moli: { mid: 3632310847014973, name: '茉莉老师', upName: '茉莉老师讲语文' },
  sanyue: { mid: 470040839, name: '叁月聚粮', upName: '叁月聚粮' },
}
const TOPIC_SEASON = { seasonId: 8079367, title: '高考冲刺100讲' }
const BV_RE = /^BV[0-9A-Za-z]{10}$/

let failures = 0
let warnings = 0
const pass = (message) => console.log(`  ✓ ${message}`)
const fail = (message) => {
  failures += 1
  console.error(`  ✗ ${message}`)
}
const warn = (message) => {
  warnings += 1
  console.warn(`  ! ${message}`)
}
const isInt = (value) => Number.isInteger(value)
const isPositiveInt = (value) => Number.isInteger(value) && value > 0

function formatClock(seconds) {
  const s = Math.max(0, Math.round(seconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
}

function readJson(path, label) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'))
  } catch (error) {
    fail(`${label} 无法读取/解析：${error.message}`)
    return null
  }
}

function checkSubjectShape(subject) {
  const keys = Object.keys(subject).sort()
  const expected = ['courses', 'id', 'name']
  if (keys.length !== expected.length || keys.some((key, index) => key !== expected[index])) {
    fail(`科目顶层字段应为 id/name/courses，实际：${keys.join(',')}`)
  } else {
    pass('科目顶层字段：id/name/courses')
  }
  if (subject.id !== 'chinese') fail(`科目 id 应为 chinese，实际 ${subject.id}`)
  else pass('科目 id = chinese')
  if (subject.name !== '语文') fail(`科目 name 应为 语文，实际 ${subject.name}`)
  else pass('科目 name = 语文')
  if (!Array.isArray(subject.courses) || subject.courses.length !== 2) {
    fail(`courses 应为 2 套（茉莉/叁月），实际 ${Array.isArray(subject.courses) ? subject.courses.length : '非数组'}`)
  } else {
    pass('courses 共 2 套课')
  }
  const ids = new Set()
  for (const course of subject.courses ?? []) {
    if (ids.has(course?.id)) fail(`课程 id 重复：${course?.id}`)
    ids.add(course?.id)
  }
  for (const expectedId of Object.keys(EXPECTED_UPS)) {
    if (!ids.has(expectedId)) fail(`缺少课程 ${expectedId}`)
  }
}

function checkCourse(course, expected) {
  const prefix = `${expected.name}(${course.id})`
  if (!course || typeof course !== 'object') {
    fail(`${expected.name} 课程对象缺失`)
    return { systemCount: 0, systemMinutes: 0, topicVideos: 0 }
  }
  if (course.name !== expected.name) fail(`${prefix} name 应为 ${expected.name}，实际 ${course.name}`)
  else pass(`${prefix} name 正确`)

  // up
  if (course.up?.mid !== expected.mid) {
    fail(`${prefix} up.mid 应为 ${expected.mid}，实际 ${course.up?.mid}`)
  } else pass(`${prefix} up.mid 正确`)
  if (course.up?.name !== expected.upName) {
    fail(`${prefix} up.name 应为 ${expected.upName}，实际 ${course.up?.name}`)
  } else pass(`${prefix} up.name 正确`)
  if (String(course.up?.space) !== `https://space.bilibili.com/${expected.mid}`) {
    fail(`${prefix} up.space 应为 https://space.bilibili.com/${expected.mid}，实际 ${course.up?.space}`)
  } else pass(`${prefix} up.space 正确`)

  // topics（先校验结构，bvid 收集稍后统一做）
  const topics = Array.isArray(course.topics) ? course.topics : []
  if (!Array.isArray(course.topics)) fail(`${prefix} topics 应为数组`)
  let topicVideos = 0
  for (const topic of topics) {
    const label = `${prefix} 专题「${topic?.title}」`
    if (!topic || typeof topic !== 'object') {
      fail(`${label} 结构非法`)
      continue
    }
    if (!isInt(topic.seasonId) || topic.seasonId <= 0) fail(`${label} seasonId 非法：${topic.seasonId}`)
    if (typeof topic.id !== 'string' || !topic.id) fail(`${label} id 缺失`)
    if (!Array.isArray(topic.videos)) {
      fail(`${label} videos 不是数组`)
      continue
    }
    if (topic.count !== topic.videos.length) {
      fail(`${label} count=${topic.count} 与 videos.length=${topic.videos.length} 不一致`)
    }
    const expectedMin = Math.round(topic.videos.reduce((sum, video) => sum + (video?.duration ?? 0), 0) / 60)
    if (topic.durationMin !== expectedMin) {
      fail(`${label} durationMin=${topic.durationMin} 与视频总时长换算 ${expectedMin} 不一致`)
    }
    topicVideos += topic.videos.length
    const localSeen = new Set()
    for (const video of topic.videos) {
      const videoLabel = `${label} 视频「${video?.title}」`
      if (!video || typeof video !== 'object') {
        fail(`${videoLabel} 结构非法`)
        continue
      }
      if (localSeen.has(video.bvid)) fail(`${videoLabel} bvid 专题内重复：${video.bvid}`)
      localSeen.add(video.bvid)
      if (!isPositiveInt(video.duration)) fail(`${videoLabel} duration 非正整数：${video.duration}`)
      if (!isPositiveInt(video.pubdate)) fail(`${videoLabel} pubdate 非正整数：${video.pubdate}`)
      if (video.durationText !== formatClock(video.duration)) {
        fail(`${videoLabel} durationText=${video.durationText} 与 formatClock(${video.duration}) 不一致`)
      }
      if (!String(video.cover ?? '').startsWith('https://')) {
        fail(`${videoLabel} cover 非 https：${video.cover}`)
      }
      if (video.views !== undefined && (!isInt(video.views) || video.views < 0)) {
        fail(`${videoLabel} views 非法：${video.views}`)
      }
      if (video.partCount !== undefined && (!isInt(video.partCount) || video.partCount < 1)) {
        fail(`${videoLabel} partCount 非法：${video.partCount}`)
      }
    }
  }
  if (topics.length > 0) pass(`${prefix} 专题 ${topics.length} 个 / ${topicVideos} 条视频`)

  // systemCourse
  const system = course.systemCourse
  if (!system || typeof system !== 'object') {
    fail(`${prefix} systemCourse 缺失`)
    return { systemCount: 0, systemMinutes: 0, topicVideos }
  }
  if (!isPositiveInt(system.kpCount)) fail(`${prefix} systemCourse.kpCount 非正整数：${system.kpCount}`)
  if (!isPositiveInt(system.durationMin)) fail(`${prefix} systemCourse.durationMin 非正整数：${system.durationMin}`)
  if (!Array.isArray(system.modules) || system.modules.length === 0) {
    fail(`${prefix} systemCourse.modules 为空`)
    return { systemCount: 0, systemMinutes: 0, topicVideos }
  }
  let systemCount = 0
  let moduleMinutes = 0
  const moduleIds = new Set()
  const moduleNames = new Set()
  for (const module of system.modules) {
    const label = `${prefix} 模块「${module?.name}」`
    if (!module || typeof module !== 'object') {
      fail(`${label} 结构非法`)
      continue
    }
    if (typeof module.id !== 'string' || !module.id) fail(`${label} id 缺失`)
    else if (!module.id.startsWith(`${course.id}-`)) fail(`${label} id 未带 ${course.id}- 前缀：${module.id}`)
    if (moduleIds.has(module.id)) fail(`${prefix} 模块 id 重复：${module.id}`)
    moduleIds.add(module.id)
    if (moduleNames.has(module.name)) fail(`${prefix} 模块名重复：${module.name}`)
    moduleNames.add(module.name)
    if (!Array.isArray(module.items) || module.items.length === 0) {
      fail(`${label} items 为空或非数组`)
      continue
    }
    if (module.count !== module.items.length) {
      fail(`${label} count=${module.count} 与 items.length=${module.items.length} 不一致`)
    }
    if (module.items.length > 30) fail(`${label} 超过 30 条（应拆分）`)
    if (module.items.length < 5) warn(`${label} 只有 ${module.items.length} 条（建议 5~30）`)
    const expectedMin = Math.round(module.items.reduce((sum, item) => sum + (item?.duration ?? 0), 0) / 60)
    if (module.durationMin !== expectedMin) {
      fail(`${label} durationMin=${module.durationMin} 与 items 换算 ${expectedMin} 不一致`)
    }
    systemCount += module.items.length
    moduleMinutes += module.durationMin
    module.items.forEach((item, index) => {
      const itemLabel = `${label} 第 ${index + 1} 条「${item?.name}」`
      if (!item || typeof item !== 'object') {
        fail(`${itemLabel} 结构非法`)
        return
      }
      if (item.p !== undefined) fail(`${itemLabel} 不应带分P字段 p（语文是独立 BV）`)
      if (item.no !== index + 1) fail(`${itemLabel} no=${item.no}，应为连续序号 ${index + 1}`)
      if (typeof item.name !== 'string' || !item.name.trim()) fail(`${itemLabel} name 为空`)
      if (typeof item.difficulty !== 'string') fail(`${itemLabel} difficulty 应为字符串（可空串）`)
      if (typeof item.level !== 'string') fail(`${itemLabel} level 应为字符串（可空串）`)
      if (!isPositiveInt(item.duration)) fail(`${itemLabel} duration 非正整数：${item.duration}`)
      if (!isPositiveInt(item.pubdate)) fail(`${itemLabel} pubdate 非正整数：${item.pubdate}`)
      if (item.durationText !== formatClock(item.duration)) {
        fail(`${itemLabel} durationText=${item.durationText} 与 formatClock(${item.duration}) 不一致`)
      }
    })
  }
  if (system.kpCount !== systemCount) {
    fail(`${prefix} systemCourse.kpCount=${system.kpCount} 与模块 items 合计 ${systemCount} 不一致`)
  } else pass(`${prefix} kpCount=${systemCount}`)
  if (system.durationMin !== moduleMinutes) {
    fail(`${prefix} systemCourse.durationMin=${system.durationMin} 与模块 durationMin 合计 ${moduleMinutes} 不一致`)
  } else pass(`${prefix} durationMin=${moduleMinutes}`)
  return { systemCount, systemMinutes: moduleMinutes, topicVideos }
}

function crossCheckRaw(subject, raw) {
  const rawBvids = new Map()
  for (const up of raw.ups ?? []) {
    for (const season of up.seasons ?? []) {
      for (const video of season.archives ?? []) rawBvids.set(video.bvid, season.title)
    }
  }
  if (rawBvids.size === 0) {
    fail('chinese-raw.json 里没有任何视频（先跑 fetch-chinese.mjs）')
    return
  }
  pass(`raw 里共 ${rawBvids.size} 条视频缓存`)

  const subjectBvids = new Set()
  for (const course of subject.courses ?? []) {
    for (const module of course.systemCourse?.modules ?? []) {
      for (const item of module.items ?? []) subjectBvids.add(item.bvid)
    }
    for (const topic of course.topics ?? []) {
      for (const video of topic.videos ?? []) subjectBvids.add(video.bvid)
    }
  }
  const missing = [...rawBvids.keys()].filter((bvid) => !subjectBvids.has(bvid))
  const extra = [...subjectBvids].filter((bvid) => !rawBvids.has(bvid))
  if (missing.length > 0) fail(`raw 中有 ${missing.length} 条视频未进入科目数据：${missing.slice(0, 8).join(', ')}`)
  else pass('raw 中每条视频都在科目数据中')
  if (extra.length > 0) fail(`科目数据中有 ${extra.length} 条视频不在 raw 里：${extra.slice(0, 8).join(', ')}`)
  else pass('科目数据没有 raw 之外的视频')

  const rawTotal = rawBvids.size
  const subjectTotal = subjectBvids.size
  if (rawTotal !== subjectTotal) {
    fail(`视频总数不一致：raw ${rawTotal} / 科目数据 ${subjectTotal}`)
  } else {
    pass(`视频总数一致：${subjectTotal} 条`)
  }
  for (const skipped of raw.skipped ?? []) {
    pass(`已跳过：${skipped.title}（${skipped.reason}）`)
  }
}

function main() {
  console.log('检查 data/chinese-subject.json ...')
  const subject = readJson(SUBJECT_PATH, 'chinese-subject.json')
  if (!subject) {
    console.error('\n校验失败：缺少科目数据')
    process.exit(1)
  }
  const raw = readJson(RAW_PATH, 'chinese-raw.json')

  checkSubjectShape(subject)

  const resultByCourse = new Map()
  for (const course of subject.courses ?? []) {
    const expected = EXPECTED_UPS[course?.id]
    if (!expected) {
      fail(`未知课程 id：${course?.id}`)
      continue
    }
    console.log(`\n检查课程：${expected.name} ...`)
    resultByCourse.set(course.id, checkCourse(course, expected))
  }

  // 跨课程 bvid 唯一（含专题）
  console.log('\n检查 bvid 唯一性 ...')
  const bvids = new Map()
  const addBvid = (bvid, where) => {
    if (!BV_RE.test(String(bvid ?? ''))) {
      fail(`${where} bvid 非法：${JSON.stringify(bvid)}`)
      return
    }
    if (bvids.has(bvid)) fail(`bvid 跨课程重复：${bvid}（${bvids.get(bvid)} 与 ${where}）`)
    else bvids.set(bvid, where)
  }
  for (const course of subject.courses ?? []) {
    for (const module of course.systemCourse?.modules ?? []) {
      for (const item of module.items ?? []) addBvid(item.bvid, `${course.id}/${module.name}`)
    }
    for (const topic of course.topics ?? []) {
      for (const video of topic.videos ?? []) addBvid(video.bvid, `${course.id}/专题${topic.title}`)
    }
  }
  pass(`科目内共 ${bvids.size} 个唯一 bvid`)

  // 专题专项：叁月「高考冲刺100讲」应作为专题
  console.log('\n检查专题 ...')
  const sanyue = (subject.courses ?? []).find((course) => course.id === 'sanyue')
  const topic = sanyue?.topics?.find((item) => item.seasonId === TOPIC_SEASON.seasonId)
  if (!topic) {
    fail(`叁月缺少专题「${TOPIC_SEASON.title}」（seasonId=${TOPIC_SEASON.seasonId}）`)
  } else {
    pass(`叁月专题「${topic.title}」${topic.videos.length} 条视频`)
    if (topic.videos.length !== 28) warn(`专题视频数为 ${topic.videos.length}，预期 28（B站 合集 total）`)
  }

  if (raw) {
    console.log('\n与 chinese-raw.json 交叉核对 ...')
    crossCheckRaw(subject, raw)
  }

  console.log('\n===== 统计 =====')
  for (const course of subject.courses ?? []) {
    const result = resultByCourse.get(course?.id) ?? { systemCount: 0, systemMinutes: 0, topicVideos: 0 }
    const modules = course.systemCourse?.modules?.length ?? 0
    console.log(
      `  ${course.name}：${modules} 模块 / ${result.systemCount} 知识点 / ${result.systemMinutes} 分钟；` +
        `专题 ${course.topics?.length ?? 0} 个 / ${result.topicVideos} 条视频`,
    )
  }

  if (failures > 0) {
    console.error(`\n校验失败：${failures} 处问题（警告 ${warnings} 处）`)
    process.exit(1)
  }
  console.log(`\n校验全部通过 ✓（警告 ${warnings} 处）`)
}

main()
