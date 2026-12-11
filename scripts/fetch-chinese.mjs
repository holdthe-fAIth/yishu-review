#!/usr/bin/env node
/**
 * 抓取「语文」两位 UP 主的 B站 合集数据，写入 data/chinese-raw.json（原始抓取缓存）。
 *
 * 只做只读抓取与缓存，不改任何科目数据：
 * - 茉莉老师讲语文 mid=3632310847014973（3 个合集）
 * - 叁月聚粮     mid=470040839      （5 个合集；「直播回放」是 series 类型，跳过）
 *
 * 用法：node scripts/fetch-chinese.mjs
 * 输出：data/chinese-raw.json（供 scripts/build-chinese-subject.mjs 生成科目数据）
 *
 * 说明：脚本可重复运行（幂等，全量覆盖 raw 文件）；带限速与失败重试；
 * 某个合集多次重试仍失败时，会记录到 raw.errors 并以非 0 退出码结束，
 * 但仍会把已抓取到的数据写入文件，便于人工核对后重跑。
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '..')
const RAW_PATH = join(root, 'data', 'chinese-raw.json')

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * 两位 UP 主与各自要抓的合集（season_id 已用 seasons_series_list 接口核对过）。
 * 不含「直播回放」——它是 series（直播回放列表）而不是 season，跳过并记录。
 */
const UPS = [
  {
    mid: 3632310847014973,
    name: '茉莉老师讲语文',
    seasons: [
      { seasonId: 9658326, title: '作文55+｜高分宝藏素材' },
      { seasonId: 9658447, title: '作文55+｜万能写作技法' },
      { seasonId: 9658451, title: '语文130+｜全题型应试技巧' },
    ],
  },
  {
    mid: 470040839,
    name: '叁月聚粮',
    seasons: [
      { seasonId: 3395447, title: '矛盾二分法' },
      { seasonId: 8196888, title: '人物素材100节｜叁月精品' },
      { seasonId: 9353475, title: '故事二分法' },
      { seasonId: 8079367, title: '高考冲刺100讲' },
      { seasonId: 2072012, title: '叁月聚粮句模本' },
    ],
  },
]

/** 统一把封面转 https（B站 接口 pic 多为 http） */
const httpsCover = (url) => String(url || '').replace(/^http:\/\//, 'https://')

async function api(url, retries = 8) {
  let lastError = new Error('unreachable')
  for (let attempt = 0; attempt < retries; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: { 'User-Agent': UA, Referer: 'https://www.bilibili.com/' },
      })
      if (!response.ok) throw new Error(`HTTP ${response.status} url=${url}`)
      const json = await response.json()
      if (json.code === 0) return json.data
      // -352/-799：B站 风控/限流，退避重试
      if (json.code === -352 || json.code === -799) {
        await sleep(3000 * (attempt + 1))
        lastError = new Error(`code=${json.code}（风控限流）url=${url}`)
        continue
      }
      throw new Error(`code=${json.code} msg=${json.message} url=${url}`)
    } catch (error) {
      lastError = error
      if (attempt === retries - 1) break
      await sleep(1500 * (attempt + 1))
    }
  }
  throw lastError
}

/**
 * 抓 UP 主主页的合集/系列列表（分页）。
 * 返回 { seasons: [...], series: [...] }，均带 meta（name/title/season_id/series_id/total/cover）。
 */
async function fetchSeasonsList(mid) {
  const seasons = []
  const series = []
  let total = 0
  for (let pageNum = 1; pageNum <= 10; pageNum += 1) {
    const data = await api(
      `https://api.bilibili.com/x/polymer/web-space/seasons_series_list?mid=${mid}&page_num=${pageNum}&page_size=20`,
    )
    const items = data?.items_lists ?? {}
    total = items?.page?.total ?? 0
    for (const item of items.seasons_list ?? []) seasons.push(item.meta ?? {})
    for (const item of items.series_list ?? []) series.push(item.meta ?? {})
    if (seasons.length + series.length >= total) break
    await sleep(800)
  }
  return { seasons, series }
}

/** 抓一个合集（season）里的全部视频，按页翻完；数量与 total 对不上视为失败。 */
async function collectSeasonArchives(mid, seasonId) {
  const videos = []
  let total = 0
  for (let pageNum = 1; pageNum <= 20; pageNum += 1) {
    const data = await api(
      `https://api.bilibili.com/x/polymer/web-space/seasons_archives_list?mid=${mid}&season_id=${seasonId}&page_num=${pageNum}&page_size=30`,
    )
    total = data?.page?.total ?? 0
    const archives = data?.archives ?? []
    for (const item of archives) {
      videos.push({
        bvid: item.bvid,
        aid: item.aid,
        title: item.title,
        cover: httpsCover(item.pic),
        duration: item.duration,
        pubdate: item.pubdate,
        views: item.stat?.view,
      })
    }
    if (videos.length >= total || archives.length === 0) break
    await sleep(800)
  }
  if (total > 0 && videos.length !== total) {
    throw new Error(`合集 ${seasonId} 视频数量不一致：抓到 ${videos.length} / total ${total}`)
  }
  return videos
}

async function fetchSeasonWithRetry(mid, seasonId) {
  let lastError = new Error('合集抓取失败')
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      return await collectSeasonArchives(mid, seasonId)
    } catch (error) {
      lastError = error
      console.warn(`  合集 ${seasonId} 第 ${attempt} 次抓取失败：${error.message}`)
      if (attempt < 3) await sleep(2500 * attempt)
    }
  }
  throw lastError
}

async function main() {
  const raw = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    source: 'https://api.bilibili.com/x/polymer/web-space/seasons_archives_list',
    ups: [],
    skipped: [],
    errors: [],
  }

  for (const spec of UPS) {
    console.log(`\n抓取 ${spec.name}（mid=${spec.mid}）合集列表...`)
    const upRaw = {
      mid: spec.mid,
      name: spec.name,
      space: `https://space.bilibili.com/${spec.mid}`,
      seasons: [],
      series: [],
    }

    let list
    try {
      list = await fetchSeasonsList(spec.mid)
    } catch (error) {
      console.error(`  合集列表抓取失败：${error.message}`)
      raw.errors.push({ mid: spec.mid, scope: 'seasons_series_list', error: error.message })
      continue
    }
    console.log(`  合集 ${list.seasons.length} 个 / 系列 ${list.series.length} 个`)

    // 直播回放等 series 类型一律跳过（不纳入系统课/专题）
    for (const meta of list.series) {
      const seriesId = meta.series_id ?? meta.season_id ?? null
      upRaw.series.push({
        seriesId,
        title: String(meta.name ?? meta.title ?? '').replace(/^合集·/, ''),
        total: meta.total ?? 0,
        cover: httpsCover(meta.cover),
      })
      raw.skipped.push({
        mid: spec.mid,
        type: 'series',
        id: seriesId,
        title: meta.name ?? meta.title ?? '',
        reason: 'series（直播回放/系列）类型，不纳入系统课或专题课',
      })
      console.log(`  跳过系列：${meta.name}（${meta.total ?? 0} 条）`)
    }

    // 只抓白名单里的合集；接口里出现但不在白名单的合集只记录，不乱塞数据
    for (const seasonSpec of spec.seasons) {
      const found = list.seasons.find((meta) => meta.season_id === seasonSpec.seasonId)
      if (!found) {
        const message = `找不到合集 ${seasonSpec.seasonId}（${seasonSpec.title}），可能被删除或改名`
        console.error(`  ${message}`)
        raw.errors.push({ mid: spec.mid, seasonId: seasonSpec.seasonId, error: message })
        continue
      }
      try {
        const archives = await fetchSeasonWithRetry(spec.mid, seasonSpec.seasonId)
        const durationMin = Math.round(
          archives.reduce((sum, video) => sum + (video.duration || 0), 0) / 60,
        )
        upRaw.seasons.push({
          seasonId: seasonSpec.seasonId,
          title: found.name ?? found.title ?? seasonSpec.title,
          cover: httpsCover(found.cover),
          total: found.total ?? archives.length,
          durationMin,
          archives,
        })
        console.log(`  ${found.name}：${archives.length} 条 / 约 ${durationMin} 分钟`)
      } catch (error) {
        console.error(`  ${found.name} 抓取失败：${error.message}`)
        raw.errors.push({
          mid: spec.mid,
          seasonId: seasonSpec.seasonId,
          title: found.name ?? seasonSpec.title,
          error: error.message,
        })
      }
      await sleep(700)
    }

    const known = new Set(spec.seasons.map((item) => item.seasonId))
    const unexpected = list.seasons.filter((meta) => !known.has(meta.season_id))
    if (unexpected.length > 0) {
      console.warn(
        `  注意：主页出现 ${unexpected.length} 个未纳入白名单的合集（未抓取）：` +
          unexpected.map((meta) => `${meta.name}(${meta.season_id})`).join('、'),
      )
      raw.warnings = raw.warnings ?? []
      raw.warnings.push({
        mid: spec.mid,
        unexpectedSeasons: unexpected.map((meta) => ({
          seasonId: meta.season_id,
          title: meta.name ?? meta.title,
          total: meta.total ?? 0,
        })),
      })
    }

    raw.ups.push(upRaw)
  }

  mkdirSync(join(root, 'data'), { recursive: true })
  writeFileSync(RAW_PATH, JSON.stringify(raw, null, 1) + '\n')

  console.log('\n===== 汇总 =====')
  for (const up of raw.ups) {
    const count = up.seasons.reduce((sum, season) => sum + season.archives.length, 0)
    const minutes = up.seasons.reduce((sum, season) => sum + season.durationMin, 0)
    console.log(`${up.name}：${up.seasons.length} 个合集 / ${count} 条视频 / 约 ${minutes} 分钟`)
    for (const season of up.seasons) {
      console.log(`  - ${season.title}：${season.archives.length}/${season.total} 条`)
    }
    for (const series of up.series) {
      console.log(`  - 跳过 ${series.title}：${series.total} 条（series 类型）`)
    }
  }
  const totalVideos = raw.ups.reduce(
    (sum, up) => sum + up.seasons.reduce((s, season) => s + season.archives.length, 0),
    0,
  )
  console.log(`合计：${totalVideos} 条视频；跳过系列 ${raw.skipped.length} 个；失败 ${raw.errors.length} 处`)
  console.log(`已写入 ${RAW_PATH}`)

  if (raw.errors.length > 0) {
    console.error('\n有合集抓取失败，请检查上面的错误信息后重新运行（已抓到的部分已写入文件）')
    process.exitCode = 1
  }
}

main().catch((error) => {
  console.error('语文数据抓取失败：', error)
  process.exit(1)
})
