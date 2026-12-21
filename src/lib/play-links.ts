import type { PlayTarget } from '../types'

/** B站网页版分P参数 `?p=` 从 1 开始（与课程数据里的 p 一致） */
export const WEB_PAGE_BASE = 1

/**
 * B站 App 深链 `bilibili://video/{bvid}?page=` 的分P偏移（唯一校准点）。
 * 真机实测（小米 / Android 17，B站 App）：page 是 **0 基**（page=0 第一集），
 * 课程数据 p 是 1 基，所以深链传 `p - 1`；网页 `?p=` 保持 p，两者不能共用。
 * 换 B站 版本 / 机型重测：`?page=0` 是第 1 集则保持 -1，`?page=1` 才是第 1 集则改 0。
 */
export const DEEP_PAGE_OFFSET = -1

export interface PlayLinks {
  /** bilibili:// 深链（唤起 B站 App） */
  deep: string
  /** 网页兜底地址（?p= 1 基） */
  web: string
  /** 数据里的 1 基分P号；无分P时 undefined */
  page?: number
  /** 深链里实际传的 page 值（含 DEEP_PAGE_OFFSET） */
  deepPage?: number
}

/** 系统课分P带 page；独立 BV（物理/语文知识点、所有专题视频）不带 */
export function buildPlayLinks(target: PlayTarget): PlayLinks {
  const page = typeof target.p === 'number' ? target.p : undefined
  const { bvid } = target
  if (page === undefined) {
    return { deep: `bilibili://video/${bvid}`, web: `https://www.bilibili.com/video/${bvid}` }
  }
  const deepPage = Math.max(0, page + DEEP_PAGE_OFFSET)
  return {
    deep: `bilibili://video/${bvid}?page=${deepPage}`,
    web: `https://www.bilibili.com/video/${bvid}?p=${Math.max(WEB_PAGE_BASE, page)}`,
    page,
    deepPage,
  }
}

/** Android 浏览器 / WebView 的 intent://：数据段用深链 page，兜底用网页版 p */
export function buildAndroidIntent(target: PlayTarget): { intent: string; web: string } {
  const { web, deepPage } = buildPlayLinks(target)
  const path =
    deepPage !== undefined ? `video/${target.bvid}?page=${deepPage}` : `video/${target.bvid}`
  const intent =
    `intent://${path}#Intent;scheme=bilibili;package=tv.danmaku.bili;` +
    `S.browser_fallback_url=${encodeURIComponent(web)};end`
  return { intent, web }
}
