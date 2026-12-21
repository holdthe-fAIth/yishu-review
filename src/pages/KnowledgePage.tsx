import { useMemo, useState } from 'react'
import { CheckIcon, ChevronDownIcon, ClockIcon } from '../components/Icons'
import { normalizeLevel } from '../components/LevelTag'
import { ProgressRing } from '../components/ProgressRing'
import { CourseSwitches } from '../components/Segmented'
import { DATA_GENERATED_AT, getSubject } from '../data'
import { formatHoursLabel, percent } from '../lib/format'
import { useJump } from '../lib/jump'
import { moduleStats, orderItems, orderModuleStats, totalSystemProgress } from '../lib/progress'
import { useApp } from '../store/AppStore'
import type { FlatSystemItem } from '../types'
import './KnowledgePage.css'

/** 难度 → 未点亮 chip 的边框色 */
const LEVEL_CHIP_CLASS: Record<string, string> = { 基础: 'k-chip--basic', 中档: 'k-chip--mid', 拔高: 'k-chip--hard' }

/** 知识体系：总进度大环 + 模块折叠列表（模块小环、知识点 chip 点击直达 B站） */
export function KnowledgePage() {
  const { state, settings } = useApp()
  const { play } = useJump()
  const subject = getSubject(settings.activeSubject, settings.activeCourses[settings.activeSubject])

  const progress = useMemo(() => totalSystemProgress(subject, state.done), [subject, state.done])
  const stats = useMemo(() => moduleStats(subject, state.done), [subject, state.done])
  const orderedStats = useMemo(
    () => orderModuleStats(stats, settings.sortCompletedLast),
    [stats, settings.sortCompletedLast],
  )
  const [expanded, setExpanded] = useState<Set<number>>(() => new Set())

  // 只给「已展开」的模块准备 chip 顺序（已勾选排到末尾）
  const chipsByModule = useMemo(() => {
    const map = new Map<number, FlatSystemItem[]>()
    for (const stat of stats) {
      if (expanded.has(stat.index)) {
        map.set(stat.index, orderItems(subject.itemsByModuleId.get(stat.module.id) ?? [], state.done, settings.sortCompletedLast))
      }
    }
    return map
  }, [stats, expanded, subject, state.done, settings.sortCompletedLast])

  const allExpanded = expanded.size >= subject.totalModules
  const watchedLabel = progress.secondsDone > 0 ? formatHoursLabel(progress.secondsDone) : '约 0 分钟'
  const toggleModule = (index: number) =>
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(index)) next.delete(index)
      else next.add(index)
      return next
    })
  const toggleAll = () =>
    setExpanded((prev) => (prev.size >= subject.totalModules ? new Set<number>() : new Set(subject.modules.map((_, i) => i))))
  const jumpToItem = (moduleName: string, item: FlatSystemItem) =>
    play({ kind: 'system', key: item.key, name: item.name, bvid: item.bvid, p: item.p, subtitle: moduleName })

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1 className="page-title">知识体系</h1>
          <p className="page-subtitle">
            {subject.course.up.name} · {subject.totalModules} 个模块 · {subject.totalKp} 个知识点 · 内容更新于{' '}
            {DATA_GENERATED_AT.slice(0, 10)}
          </p>
        </div>
      </header>

      <CourseSwitches subject={subject} className="k-subject" />

      <section className="card k-hero">
        <ProgressRing size={124} stroke={10} value={progress.ratio} label={`${subject.info.name}系统课总进度`}>
          <span className="k-hero__pct">{percent(progress.ratio)}<i>%</i></span>
          <span className="k-hero__pct-label">总进度</span>
        </ProgressRing>
        <div className="k-hero__info">
          <p className="k-hero__done">已完成 <b>{progress.done}</b> / {subject.totalKp} 个知识点</p>
          <p className="k-hero__time"><ClockIcon size={14} />{watchedLabel}</p>
          <p className="k-hero__hint">按模块顺序复习 · 点知识点直达 B站对应视频</p>
        </div>
      </section>

      <div className="section-title">
        <span>全部模块</span>
        <button type="button" className="k-expandall" onClick={toggleAll}>{allExpanded ? '收起全部' : '展开全部'}</button>
      </div>

      <section className="card k-modules">
        {orderedStats.map((stat) => {
          const module = stat.module
          const open = expanded.has(stat.index)
          const chips = chipsByModule.get(stat.index) ?? []
          return (
            <article className={`k-module ${open ? 'is-open' : ''}`.trim()} key={module.id}>
              <button type="button" className="k-module__head" aria-expanded={open}
                aria-controls={`k-items-${module.id}`} onClick={() => toggleModule(stat.index)}>
                <ProgressRing size={24} stroke={3} value={stat.ratio} label={`${module.name} 完成 ${percent(stat.ratio)}%`} />
                <span className="k-module__name">{module.name}</span>
                <span className="k-module__count">已看 <b>{stat.done}</b> / {stat.total}</span>
                <ChevronDownIcon size={16} className={`k-module__chev ${open ? 'is-open' : ''}`.trim()} />
              </button>
              {open ? (
                <div className="k-module__items" id={`k-items-${module.id}`}>
                  {chips.map((item) => {
                    const done = Boolean(state.done[item.key])
                    const level = normalizeLevel(item.level, item.difficulty)
                    return (
                      <button key={item.key} type="button"
                        className={`chip k-chip ${done ? 'is-active' : ''} ${done ? '' : LEVEL_CHIP_CLASS[level] ?? ''}`.trim()}
                        title={`${module.name} · ${item.name} · ${item.durationText}`}
                        onClick={() => jumpToItem(module.name, item)}>
                        {done ? <CheckIcon size={12} strokeWidth={3} /> : null}
                        <span className="k-chip__text">{item.name}</span>
                      </button>
                    )
                  })}
                </div>
              ) : null}
            </article>
          )
        })}
      </section>
    </div>
  )
}
