import {
  memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState,
  type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent, type ReactNode,
} from 'react'
import { CheckButton } from '../components/CheckButton'
import { GeneratedCover, RemoteCover } from '../components/Cover'
import { CheckIcon, ChevronDownIcon, CopyIcon, ExternalLinkIcon, PlayIcon, SearchIcon } from '../components/Icons'
import { LevelTag } from '../components/LevelTag'
import { Segmented, CourseSwitches } from '../components/Segmented'
import { ActionSheet, type ActionSheetItem } from '../components/Sheet'
import { useToast } from '../components/Toast'
import { APP_NAME } from '../config'
import {
  DATA_GENERATED_AT, formatPubdate, getSubject, isStaleVideo, moduleChar,
  moduleColor, pubdateRelative, topicGradient, type GradientPair, type SubjectView,
} from '../data'
import { openInBrowser } from '../lib/bilibili'
import { formatCount, percent } from '../lib/format'
import { useJump } from '../lib/jump'
import {
  firstUnfinished, isModuleComplete, isTopicComplete, moduleStats,
  orderItems, orderModuleStats, orderTopics, topicStat, type ModuleStat,
} from '../lib/progress'
import { useApp } from '../store/AppStore'
import type { DoneEntry, PlayTarget } from '../types'
import './CoursePage.css'

type CourseView = 'system' | 'topic'

const VIEW_ITEMS = [
  { key: 'system' as const, label: '系统课' },
  { key: 'topic' as const, label: '专题课' },
]

/** 长按 500ms 弹菜单；移动超过 8px 视为滚动，取消长按 */
const LONG_PRESS_MS = 500
const MOVE_TOLERANCE = 8

interface MenuState { target: PlayTarget; done: boolean }

/** 卡片长按手势（pointer events）：长按 / 位移 / 右键后吃掉随后合成的 click */
function useLongPress(onLongPress: () => void) {
  const timerRef = useRef<number | null>(null)
  const originRef = useRef<{ x: number; y: number; pointerId: number } | null>(null)
  const suppressRef = useRef(false)
  const clear = useCallback(() => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    timerRef.current = null
    originRef.current = null
  }, [])
  useEffect(() => clear, [clear])

  const onPointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    clear()
    suppressRef.current = false
    originRef.current = { x: event.clientX, y: event.clientY, pointerId: event.pointerId }
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null
      originRef.current = null
      suppressRef.current = true
      onLongPress()
    }, LONG_PRESS_MS)
  }
  const onPointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    const origin = originRef.current
    if (!origin || origin.pointerId !== event.pointerId) return
    if (Math.hypot(event.clientX - origin.x, event.clientY - origin.y) > MOVE_TOLERANCE) {
      suppressRef.current = true
      clear()
    }
  }
  const onContextMenu = (event: ReactMouseEvent<HTMLElement>) => {
    event.preventDefault()
    clear()
    suppressRef.current = true
    onLongPress()
  }
  const consumeSuppressedClick = () => {
    if (!suppressRef.current) return false
    suppressRef.current = false
    return true
  }
  return {
    handlers: { onPointerDown, onPointerMove, onPointerUp: clear, onPointerCancel: clear, onPointerLeave: clear, onContextMenu },
    consumeSuppressedClick,
  }
}

/* ============ 卡片（系统课 / 专题课共用）：封面 + 打勾热区 + 标题 + 元信息 ============ */

interface VideoCardProps {
  target: PlayTarget; done: boolean; cover: ReactNode; meta: ReactNode
  onToggleDone: (key: string) => void; onPlay: (target: PlayTarget) => void; onMenu: (menu: MenuState) => void
}

function VideoCard({ target, done, cover, meta, onToggleDone, onPlay, onMenu }: VideoCardProps) {
  const openMenu = useCallback(() => onMenu({ target, done }), [onMenu, target, done])
  const { handlers, consumeSuppressedClick } = useLongPress(openMenu)
  const handleKeyDown = (event: ReactKeyboardEvent<HTMLElement>) => {
    if (event.target !== event.currentTarget) return
    if (event.key !== 'Enter' && event.key !== ' ') return
    event.preventDefault()
    onPlay(target)
  }
  return (
    <article
      className={`cp-card card pressable ${done ? 'is-done' : ''}`.trim()}
      role="button"
      tabIndex={0}
      aria-label={`${target.name}${done ? '（已完成）' : ''}`}
      {...handlers}
      onClick={() => { if (!consumeSuppressedClick()) onPlay(target) }}
      onKeyDown={handleKeyDown}
    >
      <div className="cp-card__cover">
        {cover}
        <CheckButton
          className="cp-card__check" variant="on-cover" done={done}
          onToggle={() => onToggleDone(target.key)}
          label={done ? `取消完成：${target.name}` : `标记完成：${target.name}`}
        />
      </div>
      <div className="cp-card__body">
        <h3 className="cp-card__title">{target.name}</h3>
        <div className="cp-card__meta">{meta}</div>
      </div>
    </article>
  )
}

function PubdateHint({ pubdate }: { pubdate?: number }) {
  const hint = pubdateRelative(pubdate)
  return hint ? <span className="cp-card__pubdate" title={formatPubdate(pubdate) || undefined}>{hint}</span> : null
}

const systemTarget = (item: SubjectView['systemItems'][number], subtitle: string): PlayTarget => ({
  kind: 'system', key: item.key, name: item.name, bvid: item.bvid, p: item.p, subtitle,
})

/* ============ 系统课模块折叠分组 ============ */

interface SystemModuleProps {
  subject: SubjectView; stat: ModuleStat; expanded: boolean; done: Record<string, DoneEntry>
  sortCompletedLast: boolean; onToggleModule: (id: string) => void; onToggleDone: (key: string) => void
  onPlay: (target: PlayTarget) => void; onMenu: (menu: MenuState) => void
}

/** 打勾只让被打勾的那个模块重渲染：逐个比对本模块知识点的完成状态 */
function sameModuleProps(prev: SystemModuleProps, next: SystemModuleProps): boolean {
  if (
    prev.subject !== next.subject || prev.stat.module !== next.stat.module ||
    prev.expanded !== next.expanded || prev.sortCompletedLast !== next.sortCompletedLast ||
    prev.onToggleModule !== next.onToggleModule || prev.onToggleDone !== next.onToggleDone ||
    prev.onPlay !== next.onPlay || prev.onMenu !== next.onMenu
  ) return false
  for (const item of next.subject.itemsByModuleId.get(next.stat.module.id) ?? []) {
    if (Boolean(prev.done[item.key]) !== Boolean(next.done[item.key])) return false
  }
  return true
}

const SystemModule = memo(function SystemModule({
  subject, stat, expanded, done, sortCompletedLast, onToggleModule, onToggleDone, onPlay, onMenu,
}: SystemModuleProps) {
  const module = stat.module
  // 配色用模块原始下标，列表排序后不变
  const colors = useMemo(() => moduleColor(stat.index), [stat.index])
  const items = useMemo(
    () => orderItems(subject.itemsByModuleId.get(module.id) ?? [], done, sortCompletedLast),
    [subject, module.id, done, sortCompletedLast],
  )
  const complete = isModuleComplete(stat)
  const gridId = `cp-module-${module.id}`
  return (
    <section className={`cp-module ${expanded ? 'is-open' : ''}`.trim()}>
      <div className="cp-module__panel card">
        <button type="button" className="cp-module__head" onClick={() => onToggleModule(module.id)}
          aria-expanded={expanded} aria-controls={gridId}>
          <span className="cp-module__name">{module.name}</span>
          <span className={`cp-module__count ${complete ? 'is-complete' : ''}`.trim()}>
            {complete ? '✓ ' : ''}{stat.done}/{stat.total}
          </span>
          <ChevronDownIcon size={16} className={`cp-module__chevron ${expanded ? 'is-open' : ''}`.trim()} />
        </button>
        <div className="cp-module__bar progress-bar" aria-hidden="true">
          <div className="progress-bar__fill" style={{ width: `${percent(stat.ratio)}%` }} />
        </div>
      </div>
      {expanded ? (
        <div className="cp-grid" id={gridId} role="group" aria-label={`${module.name}知识点`}>
          {items.map((item) => (
            <VideoCard
              key={item.key}
              target={systemTarget(item, module.name)}
              done={Boolean(done[item.key])}
              cover={
                <GeneratedCover char={moduleChar(module.name)} from={colors.from} to={colors.to}
                  durationText={item.durationText} dateText={formatPubdate(item.pubdate)} dateOld={isStaleVideo(item.pubdate)} />
              }
              meta={<><LevelTag level={item.level} difficulty={item.difficulty} /><PubdateHint pubdate={item.pubdate} /></>}
              onToggleDone={onToggleDone} onPlay={onPlay} onMenu={onMenu}
            />
          ))}
        </div>
      ) : null}
    </section>
  )
}, sameModuleProps)

/* ============ 专题课视图 ============ */

interface TopicViewProps {
  subject: SubjectView; activeTopicId: string; onSelectTopic: (topicId: string) => void
  done: Record<string, DoneEntry>; sortCompletedLast: boolean
  onToggleDone: (key: string) => void; onPlay: (target: PlayTarget) => void; onMenu: (menu: MenuState) => void
}

function TopicView({
  subject, activeTopicId, onSelectTopic, done, sortCompletedLast, onToggleDone, onPlay, onMenu,
}: TopicViewProps) {
  const topics = useMemo(() => orderTopics(subject.topics, subject, done, sortCompletedLast), [subject, done, sortCompletedLast])
  // 主题色按合集原始下标取，tab 重排后颜色不跟着换
  const topicColors = useMemo(() => {
    const map = new Map<string, GradientPair>()
    subject.topics.forEach((topic, index) => map.set(topic.id, topicGradient(index)))
    return map
  }, [subject.topics])
  const activeTopic = subject.topicById.get(activeTopicId) ?? topics[0]
  const colors = (activeTopic && topicColors.get(activeTopic.id)) || topicGradient(0)
  const videos = useMemo(
    () => (activeTopic ? orderItems(subject.videosByTopicId.get(activeTopic.id) ?? [], done, sortCompletedLast) : []),
    [activeTopic, subject.videosByTopicId, done, sortCompletedLast],
  )

  return (
    <div className="cp-topic">
      <div className="cp-tabs hscroll" role="tablist" aria-label="专题合集">
        {topics.map((topic) => {
          const stat = topicStat(subject, done, topic.seasonId)
          const active = topic.id === activeTopic?.id
          const complete = isTopicComplete(topic, subject, done)
          return (
            <button key={topic.id} type="button" role="tab" aria-selected={active}
              className={`chip cp-tab ${active ? 'is-active' : ''} ${complete ? 'is-complete' : ''}`.trim()}
              onClick={() => onSelectTopic(topic.id)}>
              <span className="cp-tab__title">{topic.title}</span>
              <span className="cp-tab__count">{complete ? '✓ ' : ''}{stat.done}/{stat.total}</span>
            </button>
          )
        })}
      </div>
      {activeTopic ? (
        videos.length > 0 ? (
          <div className="cp-grid">
            {videos.map((video) => (
              <VideoCard
                key={video.key}
                target={{ kind: 'topic', key: video.key, name: video.title, bvid: video.bvid, subtitle: video.topicTitle }}
                done={Boolean(done[video.key])}
                cover={
                  <RemoteCover src={video.cover} alt={video.title} fallbackChar={video.topicTitle.charAt(0) || '数'}
                    from={colors.from} to={colors.to}
                    durationText={video.partCount && video.partCount > 1 ? `${video.partCount} 讲` : video.durationText}
                    dateText={formatPubdate(video.pubdate)} dateOld={isStaleVideo(video.pubdate)} />
                }
                meta={
                  <>
                    {typeof video.views === 'number' ? (
                      <span className="cp-card__views"><PlayIcon size={11} />{formatCount(video.views)}</span>
                    ) : null}
                    <PubdateHint pubdate={video.pubdate} />
                  </>
                }
                onToggleDone={onToggleDone} onPlay={onPlay} onMenu={onMenu}
              />
            ))}
          </div>
        ) : <div className="empty">这个合集还没有视频</div>
      ) : <div className="empty">暂无专题合集</div>}
    </div>
  )
}

/* ============ 复制 BV 号（Clipboard API 失败时回退 execCommand） ============ */

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch { /* 走兜底 */ }
  try {
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.setAttribute('readonly', '')
    textarea.style.cssText = 'position:fixed;top:-1000px;opacity:0'
    document.body.appendChild(textarea)
    textarea.select()
    const ok = document.execCommand('copy')
    textarea.remove()
    return ok
  } catch { return false }
}

/* ============ 页面 ============ */

export function CoursePage({ onOpenSearch }: { onOpenSearch: () => void }) {
  const { state, settings, toggleDone } = useApp()
  const { play } = useJump()
  const { showToast } = useToast()
  const subject = getSubject(settings.activeSubject, settings.activeCourses[settings.activeSubject])

  const [view, setView] = useState<CourseView>('system')
  const [expanded, setExpanded] = useState<Set<string>>(() => {
    // 默认展开第一个未完成模块；全部学完时不自动展开
    const first = orderModuleStats(moduleStats(subject, state.done), settings.sortCompletedLast).find(
      (stat) => !isModuleComplete(stat),
    )
    return new Set(first ? [first.module.id] : [])
  })
  const [topicId, setTopicId] = useState(
    () => orderTopics(subject.topics, subject, state.done, settings.sortCompletedLast)[0]?.id ?? subject.topics[0]?.id ?? '',
  )
  const [menu, setMenu] = useState<MenuState | null>(null)

  const stats = useMemo(
    () => orderModuleStats(moduleStats(subject, state.done), settings.sortCompletedLast),
    [subject, state.done, settings.sortCompletedLast],
  )
  const completedIds = useMemo(() => stats.filter(isModuleComplete).map((stat) => stat.module.id), [stats])
  const prevCompletedRef = useRef<Set<string> | null>(null)

  // 模块学完后自动收起（只处理「未完成 → 完成」的瞬间；用户手动展开的不误关）
  useLayoutEffect(() => {
    const current = new Set(completedIds)
    const previous = prevCompletedRef.current
    prevCompletedRef.current = current
    if (!previous || !settings.sortCompletedLast) return
    const justCompleted = completedIds.filter((id) => !previous.has(id))
    if (!justCompleted.length) return
    setExpanded((prev) => {
      const next = new Set(prev)
      justCompleted.forEach((id) => next.delete(id))
      return next.size === prev.size ? prev : next
    })
  }, [completedIds, settings.sortCompletedLast])

  const nextTarget = useMemo(() => firstUnfinished(subject, state.done), [subject, state.done])

  const toggleModule = useCallback((id: string) => {
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }, [])
  const openMenu = useCallback((next: MenuState) => setMenu(next), [])

  const copyBv = async (bvid: string) => {
    showToast((await copyText(bvid)) ? '已复制 BV 号' : '复制失败，请手动复制')
  }

  const menuItems: ActionSheetItem[] = menu
    ? [
        {
          key: 'toggle', label: menu.done ? '取消完成' : '标记完成', icon: <CheckIcon size={18} />,
          onClick: () => { toggleDone(menu.target.key); showToast(menu.done ? '已取消完成' : '已标记完成 ✓') },
        },
        { key: 'copy', label: '复制 BV 号', icon: <CopyIcon size={18} />, onClick: () => void copyBv(menu.target.bvid) },
        { key: 'browser', label: '在浏览器打开', icon: <ExternalLinkIcon size={18} />, onClick: () => void openInBrowser(menu.target) },
      ]
    : []

  return (
    <div className="page cp-page">
      <header className="page-head cp-head">
        <div className="cp-head__text">
          <h1 className="page-title">{APP_NAME}</h1>
          <p className="page-subtitle">
            {subject.course.up.name} · 高中{subject.info.name} · {subject.totalKp} 个知识点 ·{' '}
            <span className="cp-head__updated">内容更新于 {DATA_GENERATED_AT.slice(0, 10)}</span>
          </p>
        </div>
        <button type="button" className="icon-btn" onClick={onOpenSearch} aria-label="搜索知识点">
          <SearchIcon size={20} />
        </button>
      </header>

      <CourseSwitches subject={subject} className="cp-subject" />

      {/* 紧凑入口：只保留「继续复习」，总进度放在知识体系页 */}
      <div className="cp-continue">
        <button type="button" className="btn btn--primary cp-continue__btn"
          onClick={() => { if (nextTarget) play(systemTarget(nextTarget, nextTarget.moduleName)) }} disabled={!nextTarget}>
          {nextTarget ? (<><PlayIcon size={16} />继续复习</>) : '🎉 全部完成'}
        </button>
        {nextTarget ? (
          <span className="cp-continue__hint">{nextTarget.moduleName} · {nextTarget.name}</span>
        ) : null}
      </div>

      {subject.totalTopics > 0 ? (
        <div className="cp-seg">
          <Segmented items={VIEW_ITEMS} value={view} onChange={setView} ariaLabel="课程类型" />
        </div>
      ) : null}

      {view === 'system' || subject.totalTopics === 0 ? (
        stats.length > 0 ? (
          <div className="cp-modules">
            {stats.map((stat) => (
              <SystemModule
                key={stat.module.id} subject={subject} stat={stat}
                expanded={expanded.has(stat.module.id)} done={state.done}
                sortCompletedLast={settings.sortCompletedLast}
                onToggleModule={toggleModule} onToggleDone={toggleDone} onPlay={play} onMenu={openMenu}
              />
            ))}
          </div>
        ) : <div className="empty">暂无系统课模块</div>
      ) : (
        <TopicView subject={subject} activeTopicId={topicId} onSelectTopic={setTopicId} done={state.done}
          sortCompletedLast={settings.sortCompletedLast}
          onToggleDone={toggleDone} onPlay={play} onMenu={openMenu} />
      )}

      <ActionSheet open={menu !== null} title={menu?.target.name} items={menuItems} onClose={() => setMenu(null)} />
    </div>
  )
}
