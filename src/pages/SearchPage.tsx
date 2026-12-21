import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { COURSE_VIEW_BY_KEY, TOTAL_KP, TOTAL_TOPIC_VIDEOS, moduleChar, moduleColor, topicGradient } from '../data'
import { useApp } from '../store/AppStore'
import { useJump } from '../lib/jump'
import { searchAll, type SearchHit } from '../lib/search'
import { LevelTag, normalizeLevel } from '../components/LevelTag'
import { ArrowLeftIcon, CloseIcon, SearchIcon } from '../components/Icons'
import { GeneratedCover, RemoteCover } from '../components/Cover'
import { CheckButton } from '../components/CheckButton'
import type { FlatSystemItem, FlatTopicVideo } from '../types'
import './SearchPage.css'

type LevelFilter = '全部' | '基础' | '中档' | '拔高'
const LEVEL_FILTERS: LevelFilter[] = ['全部', '基础', '中档', '拔高']

function ResultRow(props: {
  cover: ReactNode; title: string; meta: ReactNode; done: boolean; label: string
  onToggle: () => void; onPlay: () => void
}) {
  return (
    <li className="search-result">
      <button type="button" className="search-result__main pressable" onClick={props.onPlay}>
        <div className="search-result__cover">{props.cover}</div>
        <div className="search-result__info">
          <div className="search-result__title">{props.title}</div>
          <div className="search-result__meta">{props.meta}</div>
        </div>
      </button>
      <CheckButton variant="light" done={props.done} onToggle={props.onToggle} label={props.label} />
    </li>
  )
}

/** 全屏搜索页：跨科目搜索知识点 + 专题视频，支持难度筛选 */
export function SearchPage({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { state, toggleDone } = useApp()
  const { play } = useJump()
  const [query, setQuery] = useState('')
  const [level, setLevel] = useState<LevelFilter>('全部')
  const inputRef = useRef<HTMLInputElement>(null)
  const keyword = query.trim().toLowerCase()

  useEffect(() => {
    if (!open) return
    setQuery('')
    setLevel('全部')
    const focusTimer = window.setTimeout(() => inputRef.current?.focus(), 80)
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.clearTimeout(focusTimer)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [open, onClose])

  const results = useMemo<SearchHit[]>(() => {
    if (!keyword) return []
    const hits = searchAll(keyword)
    const filtered = level === '全部'
      ? hits
      : hits.filter((hit) => hit.kind === 'system' && normalizeLevel(hit.item.level, hit.item.difficulty) === level)
    return filtered.slice(0, 60)
  }, [keyword, level])

  if (!open) return null

  const jumpSystem = (item: FlatSystemItem) => {
    play({ kind: 'system', key: item.key, name: item.name, bvid: item.bvid, p: item.p, subtitle: item.moduleName })
    onClose()
  }
  const jumpTopic = (video: FlatTopicVideo) => {
    play({ kind: 'topic', key: video.key, name: video.title, bvid: video.bvid, subtitle: video.topicTitle })
    onClose()
  }

  return (
    <div className="search-page" role="dialog" aria-modal="true" aria-label="搜索">
      <div className="search-page__head">
        <button type="button" className="icon-btn" onClick={onClose} aria-label="返回">
          <ArrowLeftIcon size={22} />
        </button>
        <div className="search-page__input-wrap">
          <SearchIcon size={16} />
          <input ref={inputRef} value={query} onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索知识点 / 专题视频" aria-label="搜索知识点或专题视频" enterKeyHint="search" />
          {query ? (
            <button type="button" className="search-page__clear" onClick={() => setQuery('')} aria-label="清空搜索">
              <CloseIcon size={14} />
            </button>
          ) : null}
        </div>
      </div>

      <div className="search-page__filters hscroll">
        {LEVEL_FILTERS.map((item) => (
          <button key={item} type="button" className={`chip ${level === item ? 'is-active' : ''}`.trim()}
            onClick={() => setLevel(item)} aria-pressed={level === item}>
            {item === '全部' ? '全部难度' : item}
          </button>
        ))}
      </div>

      <div className="search-page__body">
        {!keyword ? (
          <div className="empty">
            <div className="empty__title">搜点什么</div>
            输入关键词，搜索 {TOTAL_KP} 个知识点和 {TOTAL_TOPIC_VIDEOS} 条专题视频
          </div>
        ) : results.length === 0 ? (
          <div className="empty">
            <div className="empty__title">没有找到</div>
            换个关键词试试，或切换难度筛选
          </div>
        ) : (
          <ul className="search-results">
            {results.map((result) => {
              if (result.kind === 'system') {
                const { item } = result
                const gradient = moduleColor(item.moduleIndex)
                const done = Boolean(state.done[item.key])
                return (
                  <ResultRow
                    key={`s-${item.key}`}
                    cover={<GeneratedCover char={moduleChar(item.moduleName)} from={gradient.from} to={gradient.to} durationText={item.durationText} />}
                    title={item.name}
                    meta={
                      <>
                        <span>{item.subjectName} · {item.courseName} · {item.moduleName}</span>
                        {item.no ? <span>第 {item.no} 讲</span> : null}
                        <LevelTag level={item.level} difficulty={item.difficulty} />
                      </>
                    }
                    done={done}
                    label={`${done ? '取消' : '标记'}完成：${item.name}`}
                    onToggle={() => toggleDone(item.key)}
                    onPlay={() => jumpSystem(item)}
                  />
                )
              }
              const { video } = result
              // 按课程视图里合集的原始下标取主题色
              const view = COURSE_VIEW_BY_KEY.get(`${video.subjectId}:${video.courseId}`)
              const topicIndex = view?.topics.findIndex((topic) => topic.seasonId === video.seasonId) ?? -1
              const gradient = topicGradient(Math.max(0, topicIndex))
              const done = Boolean(state.done[video.key])
              return (
                <ResultRow
                  key={`t-${video.key}`}
                  cover={
                    <RemoteCover src={video.cover} alt={video.title} fallbackChar={video.topicTitle.charAt(0)}
                      from={gradient.from} to={gradient.to}
                      durationText={video.partCount && video.partCount > 1 ? `${video.partCount} 讲` : video.durationText} />
                  }
                  title={video.title}
                  meta={<span>{video.subjectName} · {video.courseName} · 专题 · {video.topicTitle}</span>}
                  done={done}
                  label={`${done ? '取消' : '标记'}完成：${video.title}`}
                  onToggle={() => toggleDone(video.key)}
                  onPlay={() => jumpTopic(video)}
                />
              )
            })}
          </ul>
        )}
      </div>
    </div>
  )
}
