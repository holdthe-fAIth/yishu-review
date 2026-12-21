import { Capacitor } from '@capacitor/core'
import { AppLauncher } from '@capacitor/app-launcher'
import type { PlayTarget } from '../types'
import { buildAndroidIntent, buildPlayLinks, type PlayLinks } from './play-links'

export { buildAndroidIntent, buildPlayLinks }
export type { PlayLinks }

/** 是否运行在 Capacitor 原生容器（APK）里 */
export function isNativeApp(): boolean {
  try {
    return Capacitor.isNativePlatform()
  } catch {
    return false
  }
}

/**
 * 原生打开 URL：@capacitor/app-launcher v6 的 canOpenUrl 实际只接受**包名**，
 * 传深链永远 false，所以直接 openUrl 并按 completed 判断。
 */
async function tryOpenNative(url: string): Promise<boolean> {
  try {
    return Boolean((await AppLauncher.openUrl({ url }))?.completed)
  } catch {
    return false
  }
}

/** 打开浏览器版 B站（长按菜单「在浏览器打开」） */
export async function openInBrowser(target: PlayTarget): Promise<void> {
  const { web } = buildPlayLinks(target)
  if (isNativeApp() && (await tryOpenNative(web))) return
  window.open(web, '_blank', 'noopener,noreferrer')
}

const isAndroid = (): boolean => /Android/i.test(navigator.userAgent)
const isMobile = (): boolean =>
  /Android|iPhone|iPad|iPod|HarmonyOS|Mobile|MicroMessenger/i.test(navigator.userAgent)

export type OpenMode = 'app' | 'web'

/**
 * 唤起 B站 App 播放对应视频：
 * APK 直接深链（失败试简化深链 → 浏览器）；Android 浏览器走 intent://；
 * iOS / HarmonyOS 走 bilibili:// 并 1.2s 兜底；桌面开网页版。
 */
export async function openInBilibili(target: PlayTarget): Promise<OpenMode> {
  const { deep, web } = buildPlayLinks(target)
  if (isNativeApp()) {
    for (const url of [deep, `bilibili://video/${target.bvid}`]) {
      if (await tryOpenNative(url)) return 'app'
    }
    if (await tryOpenNative(web)) return 'web'
  } else if (isAndroid()) {
    window.location.href = buildAndroidIntent(target).intent
    return 'app'
  } else if (isMobile()) {
    window.location.href = deep
    window.setTimeout(() => {
      if (document.visibilityState === 'visible') window.location.href = web
    }, 1200)
    return 'app'
  }
  window.open(web, '_blank', 'noopener,noreferrer')
  return 'web'
}

/** 复制用文本（BV 号） */
export const copyTextFor = (target: PlayTarget): string => target.bvid

export interface DeepLinkDiagnostics {
  environment: 'APK' | '浏览器 / PWA'
  biliInstalled: boolean | null
  deepUrl: string
  webUrl: string
  detail: string
}

/** 跳转诊断（「我的 → 设置 → 测试 B站 跳转」用） */
export async function diagnoseBilibiliJump(target: PlayTarget): Promise<DeepLinkDiagnostics> {
  const { deep, web, page, deepPage } = buildPlayLinks(target)
  const pageNote =
    page !== undefined
      ? `第 ${page} 分P → App 深链 page=${deepPage}（B站 App 从 0 起算），网页版 ?p=${page}。`
      : '该视频没有分P，深链和网页版都不带 page 参数。'
  if (!isNativeApp()) {
    return {
      environment: '浏览器 / PWA',
      biliInstalled: null,
      deepUrl: deep,
      webUrl: web,
      detail:
        (isAndroid()
          ? '当前是浏览器/PWA 环境，会使用 intent:// 尝试唤起 B站 App（未安装则回退网页版）。若被浏览器拦截，请用系统浏览器打开。'
          : '当前不是 Android 环境，点视频会打开网页版 B站（桌面端行为）。手机安装 APK 后可直接跳 B站 App。') +
        pageNote,
    }
  }
  let biliInstalled: boolean | null = null
  try {
    // canOpenUrl 的参数是包名，检查 B站 App 是否安装
    biliInstalled = Boolean((await AppLauncher.canOpenUrl({ url: 'tv.danmaku.bili' }))?.value)
  } catch {
    biliInstalled = null
  }
  return {
    environment: 'APK',
    biliInstalled,
    deepUrl: deep,
    webUrl: web,
    detail:
      (biliInstalled
        ? '已检测到 B站 App（tv.danmaku.bili）。点视频时会直接打开 B站对应分P；如仍跳浏览器，请把此页截图发给开发者。'
        : '未检测到 B站 App 包名 tv.danmaku.bili。请确认已安装「哔哩哔哩」；未安装时会打开网页版。') +
      pageNote,
  }
}
