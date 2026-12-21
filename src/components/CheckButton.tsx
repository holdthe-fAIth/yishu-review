import { CheckIcon } from './Icons'

interface CheckButtonProps {
  done: boolean
  onToggle: () => void
  size?: number
  /** on-cover：封面上的深色底；light：白底卡片上用 */
  variant?: 'on-cover' | 'light'
  label?: string
  className?: string
}

/** 卡片右上角打勾热区：stopPropagation，点它绝不触发跳转 */
export function CheckButton({
  done,
  onToggle,
  size = 18,
  variant = 'on-cover',
  label,
  className = '',
}: CheckButtonProps) {
  const stop = (event: { stopPropagation: () => void }) => event.stopPropagation()
  return (
    <button
      type="button"
      className={`check-btn check-btn--${variant} ${done ? 'is-done' : ''} ${className}`.trim()}
      style={{ width: size + 16, height: size + 16 }}
      aria-label={label ?? (done ? '取消完成' : '标记完成')}
      aria-pressed={done}
      onPointerDown={stop}
      onMouseDown={stop}
      onTouchStart={stop}
      onClick={(event) => {
        event.stopPropagation()
        event.preventDefault()
        onToggle()
      }}
    >
      <span className="check-btn__circle" style={{ width: size, height: size }}>
        <CheckIcon size={Math.round(size * 0.66)} strokeWidth={3.2} />
      </span>
    </button>
  )
}
