import { createContext, useContext, useEffect, useMemo, useReducer, type ReactNode } from 'react'
import type { AppState, DoneEntry, PendingItem, Settings } from '../types'

/** localStorage 只用一个 key，所有状态读写都收口在这里 */
export const STORAGE_KEY = 'yishu-review:state:v1'

export const DEFAULT_SETTINGS: Settings = {
  confirmBeforeJump: false, returnPrompt: true, theme: 'auto', sortCompletedLast: true,
  autoCheckUpdate: true, updateUrl: '', activeSubject: 'math', activeCourses: {},
}

export const createDefaultState = (): AppState => ({ v: 1, done: {}, settings: { ...DEFAULT_SETTINGS } })

/** 旧 key 迁移：s:{p} / t:{seasonId}:{bvid} 都是数学，统一补 math: 前缀 */
const migrateKey = (key: string): string => (key.startsWith('s:') || key.startsWith('t:') ? `math:${key}` : key)

function sanitizeDone(raw: unknown): Record<string, DoneEntry> {
  const out: Record<string, DoneEntry> = {}
  if (!raw || typeof raw !== 'object') return out
  for (const [rawKey, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!rawKey) continue
    const key = migrateKey(rawKey)
    const at = (value as { at?: unknown } | null)?.at
    if (typeof at === 'number' && Number.isFinite(at)) {
      if (!out[key] || at > out[key].at) out[key] = { at }
    } else if (value === true && !out[key]) {
      out[key] = { at: Date.now() } // 兼容「只有 key 没有时间」的旧数据
    }
  }
  return out
}

/** 只保留 string 值；失效课程 id 读取时由 getSubject() 回退第一套课 */
function sanitizeActiveCourses(raw: unknown): Record<string, string> {
  const out: Record<string, string> = {}
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out
  for (const [subjectId, courseId] of Object.entries(raw as Record<string, unknown>)) {
    if (subjectId && typeof courseId === 'string' && courseId) out[subjectId] = courseId
  }
  return out
}

function normalizePending(raw: unknown): PendingItem | undefined {
  const value = raw as Partial<PendingItem> | null | undefined
  if (!value || typeof value !== 'object' || typeof value.key !== 'string' || !value.key) return undefined
  if (typeof value.name !== 'string' || !value.name) return undefined
  if (typeof value.at !== 'number' || !Number.isFinite(value.at)) return undefined
  return { key: migrateKey(value.key), name: value.name, at: value.at }
}

/** 把任意来源（localStorage / 导入文件）的数据规范化成合法 AppState */
export function normalizeState(raw: unknown): AppState {
  const value = (raw && typeof raw === 'object' ? raw : {}) as { done?: unknown; pending?: unknown; settings?: Partial<Settings> }
  const s = value.settings ?? {}
  const bool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback)
  const theme = s.theme === 'light' || s.theme === 'dark' || s.theme === 'auto' ? s.theme : DEFAULT_SETTINGS.theme
  return {
    v: 1,
    done: sanitizeDone(value.done),
    pending: normalizePending(value.pending),
    settings: {
      confirmBeforeJump: bool(s.confirmBeforeJump, DEFAULT_SETTINGS.confirmBeforeJump),
      returnPrompt: bool(s.returnPrompt, DEFAULT_SETTINGS.returnPrompt),
      theme,
      sortCompletedLast: bool(s.sortCompletedLast, DEFAULT_SETTINGS.sortCompletedLast),
      autoCheckUpdate: bool(s.autoCheckUpdate, DEFAULT_SETTINGS.autoCheckUpdate),
      updateUrl: typeof s.updateUrl === 'string' ? s.updateUrl : DEFAULT_SETTINGS.updateUrl,
      activeSubject: typeof s.activeSubject === 'string' && s.activeSubject ? s.activeSubject : DEFAULT_SETTINGS.activeSubject,
      activeCourses: sanitizeActiveCourses(s.activeCourses),
    },
  }
}

export function loadState(): AppState {
  try {
    const text = window.localStorage.getItem(STORAGE_KEY)
    return text ? normalizeState(JSON.parse(text)) : createDefaultState()
  } catch {
    return createDefaultState()
  }
}

type Action =
  | { type: 'toggleDone'; key: string }
  | { type: 'markDone'; key: string; at?: number }
  | { type: 'setPending'; pending: PendingItem }
  | { type: 'clearPending' }
  | { type: 'updateSettings'; patch: Partial<Settings> }
  | { type: 'replaceState'; state: AppState }
  | { type: 'reset' }

const withPendingCleared = (state: AppState, key: string, done: Record<string, DoneEntry>): AppState => ({
  ...state, done, pending: state.pending?.key === key ? undefined : state.pending,
})

function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'toggleDone': {
      const done = { ...state.done }
      if (done[action.key]) {
        delete done[action.key]
        return { ...state, done }
      }
      done[action.key] = { at: Date.now() }
      return withPendingCleared(state, action.key, done)
    }
    case 'markDone': {
      const done = { ...state.done, [action.key]: { at: action.at ?? Date.now() } }
      return withPendingCleared(state, action.key, done)
    }
    case 'setPending':
      return { ...state, pending: action.pending }
    case 'clearPending':
      return state.pending === undefined ? state : { ...state, pending: undefined }
    case 'updateSettings':
      return { ...state, settings: { ...state.settings, ...action.patch } }
    case 'replaceState':
      return normalizeState(action.state)
    case 'reset':
      return createDefaultState()
  }
}

interface AppActions {
  toggleDone(key: string): void
  markDone(key: string, at?: number): void
  setPending(pending: PendingItem): void
  clearPending(): void
  updateSettings(patch: Partial<Settings>): void
  replaceState(next: AppState): void
  reset(): void
}

interface AppContextValue extends AppActions {
  state: AppState
  settings: Settings
}

const AppContext = createContext<AppContextValue | null>(null)

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, loadState)

  // 任何状态变化都同步写入 localStorage；多标签页 storage 事件同步
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    } catch {
      /* 隐私模式 / 存储满时静默失败 */
    }
  }, [state])
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY || !event.newValue) return
      try {
        dispatch({ type: 'replaceState', state: normalizeState(JSON.parse(event.newValue)) })
      } catch {
        /* 忽略坏数据 */
      }
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  // 主题：light / dark / auto（跟随系统），同步浏览器 theme-color
  useEffect(() => {
    const root = document.documentElement
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const mode = state.settings.theme
      const resolved = mode === 'auto' ? (media.matches ? 'dark' : 'light') : mode
      root.dataset.theme = resolved
      root.style.colorScheme = resolved
      const meta = document.querySelector('meta[name="theme-color"]')
      if (meta) meta.setAttribute('content', resolved === 'dark' ? '#17181A' : '#FB7299')
    }
    apply()
    media.addEventListener('change', apply)
    return () => media.removeEventListener('change', apply)
  }, [state.settings.theme])

  const actions = useMemo<AppActions>(
    () => ({
      toggleDone: (key) => dispatch({ type: 'toggleDone', key }),
      markDone: (key, at) => dispatch({ type: 'markDone', key, at }),
      setPending: (pending) => dispatch({ type: 'setPending', pending }),
      clearPending: () => dispatch({ type: 'clearPending' }),
      updateSettings: (patch) => dispatch({ type: 'updateSettings', patch }),
      replaceState: (next) => dispatch({ type: 'replaceState', state: next }),
      reset: () => dispatch({ type: 'reset' }),
    }),
    [],
  )
  const value = useMemo<AppContextValue>(() => ({ state, settings: state.settings, ...actions }), [state, actions])
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp(): AppContextValue {
  const context = useContext(AppContext)
  if (!context) throw new Error('useApp 必须在 <AppProvider> 内使用')
  return context
}
