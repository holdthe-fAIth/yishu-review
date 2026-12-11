#!/usr/bin/env node
/**
 * 把 data/chinese-raw.json 转成 data/chinese-subject.json（v4 契约里的 chinese 科目对象）。
 *
 * 分工：
 * - scripts/fetch-chinese.mjs 只负责抓 B站 原始数据（raw）
 * - 本脚本负责「给高中生看的目录」：模块划分、命名、排序、汇总（count/durationMin/kpCount/durationText）
 *
 * 用法：node scripts/build-chinese-subject.mjs
 *
 * 模块划分规则（数据驱动，改动时改这里即可）：
 * 茉莉老师（44 条系统课，3 个合集）
 *   - 作文55+｜高分宝藏素材 31 条 → 按标题分：文学意象 12 / 人物 13 / 热点 6
 *   - 作文55+｜万能写作技法 5 条 → 1 个模块
 *   - 语文130+｜全题型应试技巧 8 条 → 1 个模块
 * 叁月聚粮（191 条系统课 + 28 条专题）
 *   - 矛盾二分法 111 条：2025-06 之前的老视频 57 条按主题分 4 个模块（真题/诊断/立意/技法），
 *     之后新增的 54 条「思辨命题」系列按时间拆成 2 个模块
 *   - 人物素材100节 40 条 → 课本与名著 11 / 历史与现实 29
 *   - 故事二分法 2 条 → 1 个模块
 *   - 句模本 38 条 → 句模与文笔模板 19 / 万能素材与热点 19
 *   - 高考冲刺100讲 28 条 → topics[0]（带 cover/views）
 *   - 直播回放（series）不抓也不展示
 *
 * 脚本是幂等的：重复运行结果一致；若 B站 合集新增视频导致规则覆盖不全，会直接报错并列出标题，
 * 提醒维护者补规则——不会悄悄丢数据。
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '..')
const RAW_PATH = join(root, 'data', 'chinese-raw.json')
const OUT_PATH = join(root, 'data', 'chinese-subject.json')

const MOLI_MID = 3632310847014973
const SANYUE_MID = 470040839

const MOLI_MATERIALS = 9658326
const MOLI_SKILLS = 9658447
const MOLI_EXAM = 9658451

const SANYUE_CONTRADICTION = 3395447
const SANYUE_PEOPLE = 8196888
const SANYUE_STORY = 9353475
const SANYUE_SPRINT = 8079367
const SANYUE_SENTENCES = 2072012

/** 矛盾二分法合集里 2025-06 之后发布的是「思辨命题」系列，单独拆模块 */
const OLD_VIDEO_CUTOFF = 1750000000

function formatClock(seconds) {
  const s = Math.max(0, Math.round(seconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
}

const negative = (message) => {
  throw new Error(message)
}

function loadRaw() {
  const raw = JSON.parse(readFileSync(RAW_PATH, 'utf8'))
  if (!Array.isArray(raw.ups) || raw.ups.length !== 2) negative('raw 里的 UP 主数量不是 2，先跑 fetch-chinese.mjs')
  if (Array.isArray(raw.errors) && raw.errors.length > 0) {
    negative(`raw 里有抓取失败记录（${raw.errors.length} 处），请先重跑 fetch-chinese.mjs`)
  }
  return raw
}

function seasonOf(raw, mid, seasonId) {
  const up = raw.ups.find((item) => item.mid === mid)
  if (!up) negative(`raw 里找不到 mid=${mid} 的 UP 主`)
  const season = up.seasons.find((item) => item.seasonId === seasonId)
  if (!season) negative(`raw 里找不到合集 ${seasonId}（mid=${mid}）`)
  if (!Array.isArray(season.archives) || season.archives.length === 0) {
    negative(`合集 ${seasonId} 没有抓到视频`)
  }
  if (season.total && season.archives.length !== season.total) {
    negative(`合集 ${seasonId} 条数不一致：${season.archives.length}/${season.total}`)
  }
  return season
}

const byPubdateAsc = (videos) =>
  videos.slice().sort((a, b) => (a.pubdate ?? 0) - (b.pubdate ?? 0))

/** 专题合集卡片与数学/物理一致：新视频在前（倒序） */
const byPubdateDesc = (videos) =>
  videos.slice().sort((a, b) => (b.pubdate ?? 0) - (a.pubdate ?? 0))

/** 按顺序尝试若干正则桶，第一个命中的生效；最后一个桶用 () => true 兜底 */
function bucketBy(videos, buckets) {
  const result = new Map(buckets.map((bucket) => [bucket.name, []]))
  for (const video of videos) {
    const bucket = buckets.find((item) => item.test(video))
    if (!bucket) negative(`视频没有归入任何模块：${video.bvid} ${video.title}`)
    result.get(bucket.name).push(video)
  }
  return result
}

function makeModule(id, name, videos) {
  const items = byPubdateAsc(videos).map((video, index) => ({
    bvid: video.bvid,
    no: index + 1,
    name: video.title,
    difficulty: '',
    level: '',
    duration: video.duration,
    durationText: formatClock(video.duration),
    pubdate: video.pubdate,
  }))
  if (items.length === 0) negative(`模块「${name}」没有视频`)
  if (items.length > 30) negative(`模块「${name}」有 ${items.length} 条，超过 30，需要再拆`)
  return {
    id,
    name,
    count: items.length,
    durationMin: Math.round(items.reduce((sum, item) => sum + item.duration, 0) / 60),
    items,
  }
}

function expectCount(module, expected, context) {
  if (expected !== undefined && module.count !== expected) {
    negative(`${context}「${module.name}」条数 ${module.count}，预期 ${expected}（B站 合集可能改动了，需要更新规则）`)
  }
  return module
}

function buildMoliCourse(raw) {
  console.log('划分茉莉老师 ...')
  const materials = byPubdateAsc(seasonOf(raw, MOLI_MID, MOLI_MATERIALS).archives)
  if (materials.length !== 31) negative(`茉莉「高分宝藏素材」应为 31 条，实际 ${materials.length}`)

  const HOT = /热点|押题|速递|合集|哭哭马/
  const PERSON =
    /曹植|秦始皇|简·爱|卡夫卡|张居正|上官婉儿|孙颖莎|王虹|鲁迅|李清照|林黛玉|司马迁|苏轼|李商隐/
  const buckets = bucketBy(materials, [
    { name: 'hot', test: (video) => HOT.test(video.title) },
    { name: 'person', test: (video) => PERSON.test(video.title) },
    { name: 'image', test: () => true },
  ])

  const modules = [
    makeModule('moli-01', '文学意象与名句素材', buckets.get('image')),
    makeModule('moli-02', '人物素材精选', buckets.get('person')),
    makeModule('moli-03', '热点素材与考前盘点', buckets.get('hot')),
    makeModule('moli-04', '写作技法精讲', seasonOf(raw, MOLI_MID, MOLI_SKILLS).archives),
    makeModule('moli-05', '全题型应试技巧', seasonOf(raw, MOLI_MID, MOLI_EXAM).archives),
  ]
  expectCount(modules[0], 12, '茉莉')
  expectCount(modules[1], 13, '茉莉')
  expectCount(modules[2], 6, '茉莉')
  expectCount(modules[3], 5, '茉莉')
  expectCount(modules[4], 8, '茉莉')

  const kpCount = modules.reduce((sum, module) => sum + module.count, 0)
  const durationMin = modules.reduce((sum, module) => sum + module.durationMin, 0)
  for (const module of modules) {
    console.log(`  ${module.id} ${module.name}：${module.count} 条 / ${module.durationMin} 分钟`)
  }

  return {
    id: 'moli',
    name: '茉莉老师',
    up: {
      mid: MOLI_MID,
      name: '茉莉老师讲语文',
      space: `https://space.bilibili.com/${MOLI_MID}`,
    },
    systemCourse: {
      id: 'moli',
      title: '茉莉老师 · 高中语文',
      subtitle: `作文素材 · 写作技法 · 全题型应试 · ${kpCount} 个知识点`,
      kpCount,
      durationMin,
      modules,
    },
    topics: [],
  }
}

function buildSanyueCourse(raw) {
  console.log('划分叁月聚粮 ...')
  const contradiction = byPubdateAsc(seasonOf(raw, SANYUE_MID, SANYUE_CONTRADICTION).archives)
  if (contradiction.length !== 111) negative(`叁月「矛盾二分法」应为 111 条，实际 ${contradiction.length}`)
  const oldVideos = contradiction.filter((video) => (video.pubdate ?? 0) < OLD_VIDEO_CUTOFF)
  const recentVideos = contradiction.filter((video) => (video.pubdate ?? 0) >= OLD_VIDEO_CUTOFF)
  if (oldVideos.length !== 57 || recentVideos.length !== 54) {
    negative(`矛盾二分法拆分异常：老视频 ${oldVideos.length}（预期 57）/ 思辨命题 ${recentVideos.length}（预期 54）`)
  }

  const EXAM = /202[3-6](全国|新高考|甲卷|乙卷|I卷|II卷|卷|高考|作文)|联考|模考|质检|二模|一模|押题|八省联考|安徽A10/
  const DIAGNOSE =
    /46|45|42|48|40|50分|低分|避雷|打假|雷区|雷点|毒瘤|凶手|坑|十宗罪|自杀式|怪圈|循环|废人|废文|小丑|封杀|谎言|囚徒|门槛|死得很惨|踩到.*雷|差哪儿/
  const IDEAS = /思辨|立意|审题|二元|矛盾|高端|深度|问啥是/
  const TECHNIQUE =
    /开头|结尾|结构|论证|素材|画面|文采|物象|模板|公式|技巧|方法|窍门|思路|升华|上台|教学|兜圈|憋尿|一个字/
  const oldBuckets = bucketBy(oldVideos, [
    { name: 'exam', test: (video) => EXAM.test(video.title) },
    { name: 'diagnose', test: (video) => DIAGNOSE.test(video.title) },
    { name: 'ideas', test: (video) => IDEAS.test(video.title) },
    { name: 'technique', test: (video) => TECHNIQUE.test(video.title) },
    { name: 'ideas', test: () => true },
  ])
  for (const bucket of oldBuckets.values()) {
    if (bucket.length > 30) negative(`矛盾二分法某分组超过 30 条（${bucket.length}），需要再拆`)
  }

  const recentAsc = byPubdateAsc(recentVideos)
  const half = Math.ceil(recentAsc.length / 2)

  const contradictionModules = [
    makeModule('sanyue-01', '审题立意与思辨', oldBuckets.get('ideas')),
    makeModule('sanyue-02', '结构与素材技法', oldBuckets.get('technique')),
    makeModule('sanyue-03', '作文诊断与避雷', oldBuckets.get('diagnose')),
    makeModule('sanyue-04', '真题与模考解析', oldBuckets.get('exam')),
    makeModule('sanyue-05', '思辨命题精讲（上）', recentAsc.slice(0, half)),
    makeModule('sanyue-06', '思辨命题精讲（下）', recentAsc.slice(half)),
  ]
  expectCount(contradictionModules[0], 15, '矛盾二分法')
  expectCount(contradictionModules[1], 11, '矛盾二分法')
  expectCount(contradictionModules[2], 26, '矛盾二分法')
  expectCount(contradictionModules[3], 5, '矛盾二分法')

  const people = byPubdateAsc(seasonOf(raw, SANYUE_MID, SANYUE_PEOPLE).archives)
  if (people.length !== 40) negative(`叁月「人物素材100节」应为 40 条，实际 ${people.length}`)
  const CLASSIC = /孔乙己|祥林嫂|狂人|薛宝钗|堂吉柯德|斯嘉丽|包法利|红与黑|奥德修斯|俄耳甫斯|莫比乌斯/
  const peopleBuckets = bucketBy(people, [
    { name: 'classic', test: (video) => CLASSIC.test(video.title) },
    { name: 'life', test: () => true },
  ])

  const sentences = byPubdateAsc(seasonOf(raw, SANYUE_MID, SANYUE_SENTENCES).archives)
  if (sentences.length !== 38) negative(`叁月「句模本」应为 38 条，实际 ${sentences.length}`)
  const SENTENCE = /开头|结尾|标题|句模|替换词|破题句|分论点|凑字|口水话|装b|炫技|模板|文笔|起范儿|字体|卷面/
  // 分类时先去掉开头的【…】标记再匹配，否则「【句模本】一个狗进100篇…素材」会被前缀误判成句模类
  const sentenceBuckets = bucketBy(sentences, [
    { name: 'sentence', test: (video) => SENTENCE.test(String(video.title).replace(/^【[^】]*】/, '')) },
    { name: 'material', test: () => true },
  ])

  const modules = [
    ...contradictionModules,
    makeModule('sanyue-07', '句模与文笔模板', sentenceBuckets.get('sentence')),
    makeModule('sanyue-08', '万能素材与热点', sentenceBuckets.get('material')),
    makeModule('sanyue-09', '课本与名著人物素材', peopleBuckets.get('classic')),
    makeModule('sanyue-10', '历史与现实人物素材', peopleBuckets.get('life')),
    makeModule('sanyue-11', '记叙文故事写法', seasonOf(raw, SANYUE_MID, SANYUE_STORY).archives),
  ]
  expectCount(modules[6], 19, '句模本')
  expectCount(modules[7], 19, '句模本')
  expectCount(modules[8], 11, '人物素材')
  expectCount(modules[9], 29, '人物素材')
  expectCount(modules[10], 2, '故事二分法')

  const sprintSeason = seasonOf(raw, SANYUE_MID, SANYUE_SPRINT)
  if (sprintSeason.archives.length !== 28) {
    negative(`叁月「高考冲刺100讲」应为 28 条，实际 ${sprintSeason.archives.length}`)
  }
  const sprintVideos = byPubdateDesc(sprintSeason.archives).map((video) => ({
    bvid: video.bvid,
    title: video.title,
    cover: video.cover,
    duration: video.duration,
    durationText: formatClock(video.duration),
    pubdate: video.pubdate,
    views: video.views,
  }))
  const topics = [
    {
      id: `t${SANYUE_SPRINT}`,
      seasonId: SANYUE_SPRINT,
      title: '高考冲刺100讲',
      count: sprintVideos.length,
      durationMin: Math.round(sprintVideos.reduce((sum, video) => sum + video.duration, 0) / 60),
      videos: sprintVideos,
    },
  ]

  const kpCount = modules.reduce((sum, module) => sum + module.count, 0)
  const durationMin = modules.reduce((sum, module) => sum + module.durationMin, 0)
  for (const module of modules) {
    console.log(`  ${module.id} ${module.name}：${module.count} 条 / ${module.durationMin} 分钟`)
  }
  console.log(`  专题 ${topics[0].title}：${topics[0].count} 条 / ${topics[0].durationMin} 分钟`)

  return {
    id: 'sanyue',
    name: '叁月聚粮',
    up: {
      mid: SANYUE_MID,
      name: '叁月聚粮',
      space: `https://space.bilibili.com/${SANYUE_MID}`,
    },
    systemCourse: {
      id: 'sanyue',
      title: '叁月聚粮 · 高中作文',
      subtitle: `矛盾二分法 · 人物与句模素材 · 高考冲刺 · ${kpCount} 个知识点`,
      kpCount,
      durationMin,
      modules,
    },
    topics,
  }
}

function checkBvidUnique(courses) {
  const seen = new Map()
  let total = 0
  for (const course of courses) {
    for (const module of course.systemCourse.modules) {
      for (const item of module.items) {
        if (seen.has(item.bvid)) {
          negative(`bvid 重复：${item.bvid}（${seen.get(item.bvid)} 与 ${course.id}/${module.name}）`)
        }
        seen.set(item.bvid, `${course.id}/${module.name}`)
        total += 1
      }
    }
    for (const topic of course.topics) {
      for (const video of topic.videos) {
        if (seen.has(video.bvid)) {
          negative(`bvid 重复：${video.bvid}（${seen.get(video.bvid)} 与 ${course.id}/专题）`)
        }
        seen.set(video.bvid, `${course.id}/专题`)
        total += 1
      }
    }
  }
  console.log(`\n共 ${total} 条视频，bvid 全部唯一`)
}

function main() {
  const raw = loadRaw()
  const moli = buildMoliCourse(raw)
  const sanyue = buildSanyueCourse(raw)
  const subject = { id: 'chinese', name: '语文', courses: [moli, sanyue] }

  checkBvidUnique(subject.courses)
  const rawTotal = raw.ups.reduce(
    (sum, up) => sum + up.seasons.reduce((s, season) => s + season.archives.length, 0),
    0,
  )
  const subjectTotal = subject.courses.reduce(
    (sum, course) =>
      sum +
      course.systemCourse.kpCount +
      course.topics.reduce((count, topic) => count + topic.count, 0),
    0,
  )
  if (rawTotal !== subjectTotal) {
    negative(`视频总数对不上：raw ${rawTotal} / 科目数据 ${subjectTotal}，检查是否有视频被丢弃`)
  }

  writeFileSync(OUT_PATH, JSON.stringify(subject, null, 1) + '\n')
  console.log('\n===== 汇总 =====')
  for (const course of subject.courses) {
    console.log(
      `${course.name}：${course.systemCourse.modules.length} 模块 / ${course.systemCourse.kpCount} 知识点 / ` +
        `${course.systemCourse.durationMin} 分钟；专题 ${course.topics.length} 个 / ` +
        `${course.topics.reduce((sum, topic) => sum + topic.count, 0)} 条`,
    )
  }
  console.log(`视频合计 ${subjectTotal} 条（raw ${rawTotal} 条，无丢弃）`)
  console.log(`已写入 ${OUT_PATH}`)
}

main()
