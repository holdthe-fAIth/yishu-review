#!/usr/bin/env node
/**
 * 课程数据完整性校验（v4：科目 → 多套课程 / 老师）
 * 运行：pnpm verify:data
 *
 * 校验范围：
 * - 数据结构版本 / 科目 / 课程 / key 规则
 * - 数学、物理：沿用既定精确计数与质量校验（数学 24/194/7/323，物理 36/444/2/89；
 *   数学专题视频数会随 B站 合集更新变化，更新数据后需同步这里）
 * - 语文：先做结构 / 合法性校验（两位老师各 1 套课、item 自带 bvid 等）；
 *   精确的数字等语文真实数据合并、校对后再填（见 CHINESE_EXPECTATIONS 注释）
 * - public/data/courses.json 与 data/courses.json 一致性
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const data = JSON.parse(readFileSync(resolve(here, '../data/courses.json'), 'utf8'))
const publicData = JSON.parse(readFileSync(resolve(here, '../public/data/courses.json'), 'utf8'))

let failures = 0
function check(name, pass, detail = '') {
  const ok = Boolean(pass)
  if (!ok) failures += 1
  console.log(`${ok ? '  ✓' : '  ✗'} ${name}${detail ? ` — ${detail}` : ''}`)
  return ok
}

/** 数学 / 物理计数沿用 v3，一个科目恰好 1 套课程 */
const SUBJECT_EXPECTATIONS = {
  math: {
    name: '数学',
    courses: {
      yishu: {
        name: '一数',
        mid: 14229967,
        systemBvid: 'BV147411K7xu',
        modules: 24,
        items: 194,
        topics: 7,
        videos: 323,
        seasonId: 1533671,
      },
    },
  },
  physics: {
    name: '物理',
    courses: {
      huangfuren: {
        name: '黄夫人',
        mid: 23630128,
        modules: 36,
        items: 444,
        topics: 2,
        videos: 89,
      },
    },
  },
}

/**
 * 语文：一个科目、两位老师 = 两套课程。
 * 精确计数来自 B站 实际抓取（scripts/fetch-chinese.mjs → build-chinese-subject.mjs）；
 * B站 合集新增视频后，先重跑 fetch + build，再把这里的数字同步成最新值。
 */
const CHINESE_EXPECTATION = {
  name: '语文',
  courses: {
    moli: { name: '茉莉老师', mid: 3632310847014973, modules: 5, items: 44, topics: 0, videos: 0 },
    sanyue: {
      name: '叁月聚粮',
      mid: 470040839,
      modules: 11,
      items: 191,
      topics: 1,
      videos: 28,
      seasonId: 8079367,
    },
  },
}

const subjects = Array.isArray(data.subjects) ? data.subjects : []
const bvPattern = /^BV[0-9A-Za-z]{6,}$/

function formatHours(seconds) {
  return (seconds / 3600).toFixed(1)
}

function moduleDurationMin(module) {
  return Math.round(
    (module.items ?? []).reduce((sum, item) => sum + (item.duration ?? 0), 0) / 60,
  )
}

/** 与 src/data.ts 的 systemKey 保持一致（数学带分P / 独立 BV 走 bvid） */
function systemItemKey(subjectId, course, module, item) {
  const sharedBvid = course.systemCourse?.bvid
  const bvid = item.bvid ?? module.bvid ?? sharedBvid
  if (typeof item.p === 'number') {
    return sharedBvid && bvid === sharedBvid
      ? `${subjectId}:s:${item.p}`
      : `${subjectId}:s:${bvid}:${item.p}`
  }
  return `${subjectId}:s:${bvid}`
}

console.log('课程数据校验（v4 科目 → 多套课程）：')
check('数据版本 version >= 4', data.version >= 4, `实际 ${data.version}`)
check('科目数 = 3', subjects.length === 3, `实际 ${subjects.length}`)
check(
  '科目 id 唯一',
  new Set(subjects.map((subject) => subject.id)).size === subjects.length,
)
check(
  '科目为 math / physics / chinese',
  ['math', 'physics', 'chinese'].every((id) => subjects.some((subject) => subject.id === id)),
  subjects.map((subject) => subject.id).join(','),
)
check(
  '数据生成时间不晚于当前时间',
  typeof data.generatedAt === 'string' &&
    new Date(data.generatedAt).getTime() <= Date.now() + 86_400_000,
  data.generatedAt,
)

/** 全局收集，用于 key / 课程 id 唯一性检查 */
const allCourseIds = []
const allSystemKeys = []
const allTopicKeys = []
/** 数学 / 物理的专题视频（沿用 v3 的「教辅多P合集」检查） */
const strictTopicVideos = []
/** 每个科目的模块 id，用于「模块 id 在科目内唯一」检查 */
const moduleIdsBySubject = new Map()

function checkCourse(subject, subjectId, course, expected, strict) {
  const label = `${subject.name}·${course.id}`
  const systemCourse = course.systemCourse ?? {}
  const modules = systemCourse.modules ?? []
  const items = modules.flatMap((module) => module.items ?? [])
  const topics = course.topics ?? []
  const videos = topics.flatMap((topic) => topic.videos ?? [])
  const systemBvid = systemCourse.bvid

  check(`${label} course.name = ${expected.name}`, course.name === expected.name, `实际 ${course.name}`)
  check(`${label} up.mid = ${expected.mid}`, course.up?.mid === expected.mid, `实际 ${course.up?.mid}`)
  check(
    `${label} up.space 指向 B站`,
    typeof course.up?.space === 'string' && course.up.space.includes('space.bilibili.com'),
  )
  if (expected.systemBvid) {
    check(
      `${label} 系统课 bvid = ${expected.systemBvid}`,
      systemBvid === expected.systemBvid,
      `实际 ${systemBvid}`,
    )
  }

  if (strict) {
    check(`${label} 模块数 = ${expected.modules}`, modules.length === expected.modules, `实际 ${modules.length}`)
    check(
      `${label} 知识点数 = ${expected.items}`,
      systemCourse.kpCount === expected.items && items.length === expected.items,
      `kpCount=${systemCourse.kpCount} items=${items.length}`,
    )
    check(`${label} 专题合集数 = ${expected.topics}`, topics.length === expected.topics, `实际 ${topics.length}`)
    check(`${label} 专题视频总数 = ${expected.videos}`, videos.length === expected.videos, `实际 ${videos.length}`)
    if (expected.seasonId) {
      check(
        `${label} 包含 seasonId ${expected.seasonId}`,
        topics.some((topic) => topic.seasonId === expected.seasonId),
      )
    }
  }

  check(`${label} 模块数 > 0`, modules.length > 0, `实际 ${modules.length}`)
  check(`${label} 系统课 kpCount = 知识点总数`, systemCourse.kpCount === items.length, `kpCount=${systemCourse.kpCount} items=${items.length}`)
  const badModuleCount = modules.filter((module) => module.count !== (module.items ?? []).length)
  check(
    `${label} 每个模块 count = items.length`,
    badModuleCount.length === 0,
    badModuleCount.map((module) => module.name).join(' '),
  )
  const badModuleDuration = modules.filter(
    (module) => module.durationMin !== moduleDurationMin(module),
  )
  check(
    `${label} 每个模块 durationMin 正确`,
    badModuleDuration.length === 0,
    badModuleDuration.map((module) => module.name).join(' '),
  )
  check(
    `${label} 每个模块都有 id / name / 非空 items`,
    modules.every(
      (module) =>
        typeof module.id === 'string' &&
        module.id &&
        typeof module.name === 'string' &&
        module.name &&
        Array.isArray(module.items) &&
        module.items.length > 0,
    ),
  )
  check(
    `${label} 系统课 durationMin = 模块 durationMin 之和`,
    systemCourse.durationMin === modules.reduce((sum, module) => sum + module.durationMin, 0),
  )

  const badBvid = []
  const unresolved = []
  const badP = []
  for (const module of modules) {
    for (const item of module.items ?? []) {
      const bvid = item.bvid ?? module.bvid ?? systemBvid
      if (!bvid || !bvPattern.test(bvid)) {
        unresolved.push(`${module.name}/${item.name}`)
      } else if (item.bvid && !bvPattern.test(item.bvid)) {
        badBvid.push(item.bvid)
      }
      if (typeof item.p !== 'undefined' && (typeof item.p !== 'number' || item.p < 1)) {
        badP.push(`${module.name}/${item.name}`)
      }
    }
  }
  check(`${label} 所有知识点都有可用 BV 号`, unresolved.length === 0, unresolved.slice(0, 3).join(' / '))
  check(`${label} 知识点自带 bvid 合法`, badBvid.length === 0, badBvid.slice(0, 3).join(','))
  check(`${label} 分P号合法（如有）`, badP.length === 0, badP.slice(0, 3).join(' / '))
  check(
    `${label} 系统课每个知识点都有发布时间`,
    items.every((item) => Number.isFinite(item.pubdate) && item.pubdate > 0),
    items.filter((item) => !(item.pubdate > 0)).slice(0, 3).map((item) => item.name).join('/'),
  )
  check(
    `${label} 知识点时长均为正数`,
    items.every((item) => Number.isFinite(item.duration) && item.duration > 0),
  )

  // 语文是独立 BV 的课程：每个 item 自带 bvid、不带分P；模块 id 带老师前缀
  if (subjectId === 'chinese') {
    check(
      `${label} 知识点都自带 bvid（不带分P）`,
      items.every(
        (item) =>
          typeof item.bvid === 'string' &&
          bvPattern.test(item.bvid) &&
          typeof item.p === 'undefined',
      ),
    )
    check(
      `${label} 模块 id 以 ${course.id}- 开头`,
      modules.every((module) => typeof module.id === 'string' && module.id.startsWith(`${course.id}-`)),
      modules
        .filter((module) => typeof module.id === 'string' && !module.id.startsWith(`${course.id}-`))
        .map((module) => module.id)
        .join(' '),
    )
    check(
      `${label} 模块内 no 从 1 连续`,
      modules.every((module) => module.items.every((item, index) => item.no === index + 1)),
    )
    check(
      `${label} 模块内 bvid 唯一`,
      new Set(items.map((item) => item.bvid)).size === items.length,
    )
  }

  // 数学分P：1:1 映射、范围、模块顺序
  if (subjectId === 'math') {
    const pSet = new Set()
    const dupP = []
    for (const item of items) {
      if (pSet.has(item.p)) dupP.push(item.p)
      pSet.add(item.p)
    }
    check('数学分P号全局唯一（1:1 映射）', dupP.length === 0, dupP.length ? `重复 ${dupP.join(',')}` : '')
    check('数学分P号都在 2..198', items.every((item) => item.p >= 2 && item.p <= 198))
    let ordered = true
    for (let i = 1; i < modules.length; i += 1) {
      if ((modules[i].items?.[0]?.p ?? 0) <= (modules[i - 1].items?.[0]?.p ?? 0)) ordered = false
    }
    check('数学模块顺序与数据一致（首项分P递增）', ordered)
  }

  // 系统课 key 唯一性在全局统一检查，这里先收集
  for (const module of modules) {
    for (const item of module.items ?? []) {
      allSystemKeys.push(systemItemKey(subjectId, course, module, item))
    }
  }

  // 专题合集：结构校验（数学 / 物理额外要求按发布时间排序）
  const badTopicCount = topics.filter((topic) => topic.count !== topic.videos.length)
  check(
    `${label} 专题 count = videos.length`,
    badTopicCount.length === 0,
    badTopicCount.map((topic) => topic.title).join(' '),
  )
  check(
    `${label} 专题 seasonId 唯一`,
    new Set(topics.map((topic) => topic.seasonId)).size === topics.length,
  )
  check(
    `${label} 专题 bvid 合法`,
    videos.every((video) => bvPattern.test(video.bvid)),
  )
  check(
    `${label} 专题封面均为 https`,
    videos.every((video) => typeof video.cover === 'string' && video.cover.startsWith('https://')),
  )
  check(
    `${label} 专题视频都有发布时间`,
    videos.every((video) => Number.isFinite(video.pubdate) && video.pubdate > 0),
  )
  check(
    `${label} 专题视频时长均为正数`,
    videos.every((video) => Number.isFinite(video.duration) && video.duration > 0),
  )
  if (strict) {
    check(
      `${label} 专题合集按最新发布时间降序`,
      topics.every((topic, index) => {
        if (index === 0) return true
        const latest = (item) => Math.max(...item.videos.map((video) => video.pubdate ?? 0))
        return latest(topics[index - 1]) >= latest(topic)
      }),
    )
    check(
      `${label} 合集内视频按发布时间倒序`,
      topics.every((topic) =>
        topic.videos.every(
          (video, index) =>
            index === 0 || (topic.videos[index - 1].pubdate ?? 0) >= (video.pubdate ?? 0),
        ),
      ),
    )
    const videoBvids = new Set()
    let duplicateVideo = ''
    for (const topic of topics) {
      for (const video of topic.videos) {
        if (videoBvids.has(video.bvid)) duplicateVideo = video.bvid
        videoBvids.add(video.bvid)
      }
    }
    check(`${label} 专题视频不跨合集重复`, duplicateVideo === '', duplicateVideo)
    strictTopicVideos.push(...videos)
  }
  for (const topic of topics) {
    for (const video of topic.videos) {
      allTopicKeys.push(`${subjectId}:t:${topic.seasonId}:${video.bvid}`)
    }
  }

  moduleIdsBySubject.set(subjectId, [
    ...(moduleIdsBySubject.get(subjectId) ?? []),
    ...modules.map((module) => module.id),
  ])

  return { modules, items, topics, videos }
}

/* ============ 数学 / 物理：精确计数 + 质量校验 ============ */
for (const [subjectId, expectedSubject] of Object.entries(SUBJECT_EXPECTATIONS)) {
  console.log(`\n[${expectedSubject.name}] ${subjectId}`)
  const subject = subjects.find((item) => item.id === subjectId)
  if (!check(`${expectedSubject.name}科目存在`, Boolean(subject))) continue
  check(`${expectedSubject.name} name = ${expectedSubject.name}`, subject.name === expectedSubject.name, `实际 ${subject.name}`)
  const courses = Array.isArray(subject.courses) ? subject.courses : []
  check(
    `${expectedSubject.name} courses 是非空数组`,
    courses.length > 0,
    `实际 ${Array.isArray(subject.courses) ? courses.length : typeof subject.courses}`,
  )
  const expectedIds = Object.keys(expectedSubject.courses)
  check(
    `${expectedSubject.name}课程 = ${expectedIds.join(' / ')}`,
    courses.length === expectedIds.length &&
      expectedIds.every((id) => courses.some((course) => course.id === id)),
    courses.map((course) => course.id).join(','),
  )
  for (const course of courses) {
    allCourseIds.push(course.id)
    const expected = expectedSubject.courses[course.id]
    if (!check(`${expectedSubject.name}课程 ${course.id} 在期望列表中`, Boolean(expected))) continue
    checkCourse(subject, subjectId, course, expected, true)
  }
}

/* ============ 语文：结构 / 合法性校验 + 精确计数 ============ */
console.log(`\n[${CHINESE_EXPECTATION.name}] chinese`)
const chineseSubject = subjects.find((item) => item.id === 'chinese')
if (check('语文科目存在', Boolean(chineseSubject))) {
  const chineseCourses = Array.isArray(chineseSubject.courses) ? chineseSubject.courses : []
  check('语文 name = 语文', chineseSubject.name === CHINESE_EXPECTATION.name, `实际 ${chineseSubject.name}`)
  const expectedIds = Object.keys(CHINESE_EXPECTATION.courses)
  check(
    `语文课程 = ${expectedIds.join(' / ')}`,
    chineseCourses.length === expectedIds.length &&
      expectedIds.every((id) => chineseCourses.some((course) => course.id === id)),
    chineseCourses.map((course) => course.id).join(','),
  )
  for (const course of chineseCourses) {
    allCourseIds.push(course.id)
    const expected = CHINESE_EXPECTATION.courses[course.id]
    if (!check(`语文课程 ${course.id} 在期望列表中`, Boolean(expected))) continue
    checkCourse(chineseSubject, 'chinese', course, expected, true)
  }
}

// chinese-subject.json 是 build:chinese 的产物（也是 verify:chinese 的输入），
// 必须与合并进 courses.json 的 chinese 科目完全一致，避免两边漂移。
try {
  const chineseDraft = JSON.parse(
    readFileSync(resolve(here, '../data/chinese-subject.json'), 'utf8'),
  )
  check(
    'courses.json 的 chinese 与 chinese-subject.json 一致',
    JSON.stringify(chineseSubject) === JSON.stringify(chineseDraft),
  )
} catch (error) {
  check('chinese-subject.json 可读取', false, String(error.message))
}

/* ============ 全局唯一性 ============ */
check(
  '课程 id 全局唯一',
  new Set(allCourseIds).size === allCourseIds.length,
  allCourseIds.join(','),
)
check(
  '系统课知识点 key 全局唯一',
  new Set(allSystemKeys).size === allSystemKeys.length,
  `重复 ${allSystemKeys.length - new Set(allSystemKeys).size} 个`,
)
check(
  '专题视频 key 全局唯一',
  new Set(allTopicKeys).size === allTopicKeys.length,
  `重复 ${allTopicKeys.length - new Set(allTopicKeys).size} 个`,
)
for (const [subjectId, moduleIds] of moduleIdsBySubject) {
  check(
    `${subjectId} 模块 id 在科目内唯一`,
    new Set(moduleIds).size === moduleIds.length,
  )
}
check(
  '数学 / 物理专题视频不跨课程重复',
  new Set(strictTopicVideos.map((video) => video.bvid)).size === strictTopicVideos.length,
)

// 教辅类「一本书/100讲」是单个多P视频，需带 partCount 供卡片显示「N 讲」
const seriesVideos = strictTopicVideos.filter((video) => (video.partCount ?? 1) > 1)
check(
  '教辅类多P合集已识别分P数',
  seriesVideos.length >= 10 && seriesVideos.every((video) => video.partCount >= 2),
  `识别 ${seriesVideos.length} 个`,
)

// 构建时会拷贝到 public/data，保证 PWA 可在同源检查内容更新
check(
  'public/data/courses.json 与 data/courses.json 一致',
  JSON.stringify(publicData) === JSON.stringify(data),
)

/* ============ 汇总输出 ============ */
console.log('\n数据汇总：')
for (const subject of subjects) {
  const courses = Array.isArray(subject.courses) ? subject.courses : []
  const parts = courses.map((course) => {
    const modules = course.systemCourse?.modules ?? []
    const items = modules.flatMap((module) => module.items ?? [])
    const topics = course.topics ?? []
    const videos = topics.flatMap((topic) => topic.videos ?? [])
    const seconds = items.reduce((sum, item) => sum + item.duration, 0)
    return `${course.id}(${course.name}) ${modules.length} 模块 / ${items.length} 知识点（约 ${formatHours(seconds)} 小时） / ${topics.length} 专题 ${videos.length} 视频`
  })
  console.log(`  - ${subject.name}：${parts.join('；')}`)
}
console.log(`      数据生成时间：${data.generatedAt}（version ${data.version}）`)

if (failures > 0) {
  console.error(`\n数据校验失败：${failures} 项不通过`)
  process.exit(1)
}
console.log('\n全部数据校验通过 ✓')
