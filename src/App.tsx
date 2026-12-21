import { useState } from 'react'
import { AppProvider, useApp } from './store/AppStore'
import { ToastProvider } from './components/Toast'
import { JumpProvider } from './lib/jump'
import { TabBar } from './components/TabBar'
import { ReturnPromptBar } from './components/ReturnPromptBar'
import { UpdateBanner } from './components/UpdateBanner'
import { CoursePage } from './pages/CoursePage'
import { KnowledgePage } from './pages/KnowledgePage'
import { MinePage } from './pages/MinePage'
import { SearchPage } from './pages/SearchPage'
import { getSubject } from './data'
import type { TabKey } from './types'

function AppShell() {
  const { settings } = useApp()
  const [tab, setTab] = useState<TabKey>('course')
  const [searchOpen, setSearchOpen] = useState(false)

  // 课程页 / 知识体系页按「科目 + 老师课程」重挂载：切老师后展开状态、合集选择全部重建
  const view = getSubject(settings.activeSubject, settings.activeCourses[settings.activeSubject])
  const activeKey = `${view.info.id}:${view.course.id}`

  return (
    <div className="app">
      <div className="app__frame">
        <main className="screen" key={tab}>
          {tab === 'course' ? <CoursePage key={activeKey} onOpenSearch={() => setSearchOpen(true)} /> : null}
          {tab === 'knowledge' ? <KnowledgePage key={activeKey} /> : null}
          {tab === 'mine' ? <MinePage /> : null}
        </main>
        <UpdateBanner />
        <ReturnPromptBar />
        <TabBar tab={tab} onChange={setTab} />
        <SearchPage open={searchOpen} onClose={() => setSearchOpen(false)} />
      </div>
    </div>
  )
}

export default function App() {
  return (
    <AppProvider>
      <ToastProvider>
        <JumpProvider>
          <AppShell />
        </JumpProvider>
      </ToastProvider>
    </AppProvider>
  )
}
