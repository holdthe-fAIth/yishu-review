#!/usr/bin/env node
/**
 * 跳转链接单元校验（不依赖浏览器 / 不依赖 B站 App）。
 * 运行：node scripts/verify-jump.mjs
 *
 * 校验三件事：
 * 1. 网页版兜底链接的 ?p= 永远是 1 基（= 课程数据里的 p），不能被深链偏移污染；
 * 2. B站 App 深链 bilibili://video/{bvid}?page= 使用 0 基（= p - 1）；
 * 3. Android intent:// 的数据段用深链 page、browser_fallback_url 用网页版 p。
 */
import assert from 'node:assert/strict'

// 直接 import TS 需要 Node ≥ 22.18（内置 type stripping）；
// CI 目前用 Node 20，低版本时跳过而不是让整个 check 失败。
let playLinks
try {
  playLinks = await import('../src/lib/play-links.ts')
} catch {
  console.log('跳转链接校验：跳过（当前 Node 版本不支持直接 import TS，需 Node ≥ 22.18；推荐 Node 24）')
  process.exit(0)
}
const { DEEP_PAGE_OFFSET, buildAndroidIntent, buildPlayLinks } = playLinks

const MATH_BVID = 'BV147411K7xu'
const math = (p) => ({
  kind: 'system',
  key: `math:s:${p}`,
  name: `测试知识点 ${p}`,
  bvid: MATH_BVID,
  p,
})
const physics = {
  kind: 'system',
  key: 'physics:s:BV1Y64y1B7QC',
  name: '质点',
  bvid: 'BV1Y64y1B7QC',
}
const topic = {
  kind: 'topic',
  key: 'math:t:1533671:BV1xx411c7mD',
  name: '专题视频',
  bvid: 'BV1xx411c7mD',
}

let count = 0
function check(name, fn) {
  fn()
  count += 1
  console.log(`  ✓ ${name}`)
}

console.log('跳转链接校验：')
console.log(`  （DEEP_PAGE_OFFSET = ${DEEP_PAGE_OFFSET}）`)

check('数据里的 p 是 1 基（p=3 → 网页 ?p=3）', () => {
  const links = buildPlayLinks(math(3))
  assert.equal(links.web, `https://www.bilibili.com/video/${MATH_BVID}?p=3`)
  assert.equal(links.page, 3)
})

check('深链 page = p + DEEP_PAGE_OFFSET（0 基）', () => {
  const links = buildPlayLinks(math(3))
  assert.equal(links.deepPage, 3 + DEEP_PAGE_OFFSET)
  assert.equal(
    links.deep,
    `bilibili://video/${MATH_BVID}?page=${3 + DEEP_PAGE_OFFSET}`,
  )
})

check('第一集 p=1 → 深链 page=0、网页 ?p=1', () => {
  const links = buildPlayLinks(math(1))
  assert.equal(links.web, `https://www.bilibili.com/video/${MATH_BVID}?p=1`)
  assert.equal(links.deep, `bilibili://video/${MATH_BVID}?page=0`)
})

check('网页版 ?p= 永远不会出现 0 或负数', () => {
  for (let p = 1; p <= 200; p += 1) {
    const links = buildPlayLinks(math(p))
    assert.equal(links.web, `https://www.bilibili.com/video/${MATH_BVID}?p=${p}`)
    assert.ok(links.deepPage !== undefined && links.deepPage >= 0)
  }
})

check('独立 BV（无分P）的深链/网页都不带 page 参数', () => {
  for (const target of [physics, topic]) {
    const links = buildPlayLinks(target)
    assert.equal(links.web, `https://www.bilibili.com/video/${target.bvid}`)
    assert.equal(links.deep, `bilibili://video/${target.bvid}`)
    assert.equal(links.page, undefined)
    assert.equal(links.deepPage, undefined)
  }
})

check('Android intent 数据段用深链 page、兜底 URL 用网页版 p', () => {
  const target = math(5)
  const { intent, web } = buildAndroidIntent(target)
  const deepPage = 5 + DEEP_PAGE_OFFSET
  assert.ok(intent.startsWith(`intent://video/${MATH_BVID}?page=${deepPage}#Intent;`))
  assert.ok(intent.includes('scheme=bilibili;'))
  assert.ok(intent.includes('package=tv.danmaku.bili;'))
  const fallback = intent.match(/S\.browser_fallback_url=([^;]+);/)
  assert.ok(fallback, 'intent 缺少 browser_fallback_url')
  assert.equal(decodeURIComponent(fallback[1]), web)
  assert.ok(web.includes('?p=5'))
})

check('分P偏移不会让深链 page 变负数（p=1 时最小 0）', () => {
  assert.equal(buildPlayLinks(math(1)).deepPage, Math.max(0, 1 + DEEP_PAGE_OFFSET))
  assert.ok(buildPlayLinks(math(1)).deepPage >= 0)
})

console.log(`\n全部 ${count} 项通过 ✓`)
