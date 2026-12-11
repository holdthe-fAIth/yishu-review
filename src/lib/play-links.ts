import type { PlayTarget } from '../types'

/**
 * B站网页版分P参数 `?p=` 从 1 开始（`p=1` 是第一集）。
 * 这是链接里给用户看的「第几分P」，与课程数据里的 `p` 一致。
 */
export const WEB_PAGE_BASE = 1

/**
 * B站 App 深链 `bilibili://video/{bvid}?page=` 的分P偏移（唯一校准点）。
 *
 * 实测：B站 App 的 `page` 参数是 **0 基**（page=0 第一集、page=1 第二集），
 * 而课程数据里的 `p` 是 1 基，所以深链要传 `p - 1`。
 * 网页版 `?p=` 是 1 基，保持 `p` 不变——两者不能共用同一个 page 值。
 *
 * 真机校准（换 B站 版本/换机型可重测）：
 *   打开 `bilibili://video/BV147411K7xu?page=0` 看是不是合集第 1 集；
 *   再打开 `?page=1` 看是不是第 2 集。是则保持 -1；若 page=1 才是第 1 集，改成 0。
 */
export const DEEP_PAGE_OFFSET = -1

export interface PlayLinks {
  /** bilibili:// 深链（唤起 B站 App），math 等分P课程带 page 参数 */
  deep: string
  /** 浏览器兜底网页地址（?p= 1 基） */
  web: string
  /** 人类可读的分P号（1 基，来自课程数据；无分P时 undefined） */
  page?: number
  /** 深链里实际传的 page 值（含 DEEP_PAGE_OFFSET） */
  deepPage?: number
}

/** 根据跳转目标生成深链 / 网页兜底链接（系统课分P必须带 page；独立 BV 不带） */
export function buildPlayLinks(target: PlayTarget): PlayLinks {
  const page = typeof target.p === 'number' ? target.p : undefined
  const bvid = target.bvid
  const webPage =
    page !== undefined ? Math.max(WEB_PAGE_BASE, page) : undefined
  const deepPage =
    page !== undefined ? Math.max(0, page + DEEP_PAGE_OFFSET) : undefined

  const web =
    webPage !== undefined
      ? `https://www.bilibili.com/video/${bvid}?p=${webPage}`
      : `https://www.bilibili.com/video/${bvid}`
  const deep =
    deepPage !== undefined
      ? `bilibili://video/${bvid}?page=${deepPage}`
      : `bilibili://video/${bvid}`
  return { deep, web, page, deepPage }
}

/** Android Chrome / WebView 里的 intent 方案：数据用深链 page，兜底用网页版 p */
export function buildAndroidIntent(target: PlayTarget): { intent: string; web: string } {
  const { web, deepPage } = buildPlayLinks(target)
  const path =
    deepPage !== undefined ? `video/${target.bvid}?page=${deepPage}` : `video/${target.bvid}`
  const intent =
    `intent://${path}#Intent;scheme=bilibili;` +
    `package=tv.danmaku.bili;` +
    `S.browser_fallback_url=${encodeURIComponent(web)};end`
  return { intent, web }
}
