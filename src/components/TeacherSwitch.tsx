import type { CourseInfo } from '../types'
import { Segmented, type SegmentedItem } from './Segmented'

interface TeacherSwitchProps {
  /** 当前科目的全部课程（= 老师）；顺序即切换顺序 */
  courses: CourseInfo[]
  /** 当前选中的课程 id */
  value: string
  onChange: (courseId: string) => void
  className?: string
}

/**
 * 二级老师切换：只有科目下有 2 套及以上课程时才显示（数学 / 物理没有，语文有茉莉老师 / 叁月聚粮）。
 * 复用 Segmented（size='sm'），与科目切换上下排。
 */
export function TeacherSwitch({ courses, value, onChange, className = '' }: TeacherSwitchProps) {
  if (courses.length <= 1) return null
  const items: SegmentedItem[] = courses.map((course) => ({
    key: course.id,
    label: course.name,
  }))
  return (
    <Segmented
      items={items}
      value={value}
      onChange={onChange}
      className={className}
      size="sm"
      ariaLabel="选择老师课程"
    />
  )
}
