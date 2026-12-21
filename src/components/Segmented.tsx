import { SUBJECTS, type SubjectView } from '../data'
import { useApp } from '../store/AppStore'

export interface SegmentedItem<T extends string = string> {
  key: T
  label: string
}

interface SegmentedProps<T extends string> {
  items: SegmentedItem<T>[]
  value: T
  onChange: (key: T) => void
  className?: string
  size?: 'md' | 'sm'
  ariaLabel?: string
}

/** 胶囊分段控件：科目 / 老师 / 系统课·专题课 / 主题共用 */
export function Segmented<T extends string>({
  items,
  value,
  onChange,
  className = '',
  size = 'md',
  ariaLabel,
}: SegmentedProps<T>) {
  return (
    <div className={`segmented segmented--${size} ${className}`.trim()} role="tablist" aria-label={ariaLabel}>
      {items.map((item) => (
        <button
          key={item.key}
          type="button"
          role="tab"
          aria-selected={value === item.key}
          className={`segmented__item ${value === item.key ? 'is-active' : ''}`}
          onClick={() => onChange(item.key)}
        >
          {item.label}
        </button>
      ))}
    </div>
  )
}

/** 一级科目切换 + 二级老师切换（科目下 >1 套课程才显示），选中状态直接写回 settings */
export function CourseSwitches({ subject, className = '' }: { subject: SubjectView; className?: string }) {
  const { settings, updateSettings } = useApp()
  const subjectItems: SegmentedItem[] = SUBJECTS.map((s) => ({ key: s.id, label: s.name }))
  const teacherItems: SegmentedItem[] = subject.courses.map((c) => ({ key: c.id, label: c.name }))
  return (
    <div className={className}>
      <Segmented
        items={subjectItems}
        value={subject.info.id}
        onChange={(activeSubject) => updateSettings({ activeSubject })}
        ariaLabel="选择科目"
      />
      {teacherItems.length > 1 ? (
        <Segmented
          items={teacherItems}
          value={subject.course.id}
          onChange={(courseId) =>
            updateSettings({ activeCourses: { ...settings.activeCourses, [subject.info.id]: courseId } })
          }
          size="sm"
          ariaLabel="选择老师课程"
        />
      ) : null}
    </div>
  )
}
