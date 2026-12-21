import { useState } from 'react'

interface CommonCoverProps {
  durationText: string
  dateText?: string
  /** 老视频（>2 年）用醒目颜色提示 */
  dateOld?: boolean
}

function CoverDate({ dateText, dateOld }: { dateText?: string; dateOld?: boolean }) {
  if (!dateText) return null
  return (
    <span className={`cover__date ${dateOld ? 'is-old' : ''}`.trim()} title={dateOld ? '较早的视频' : '发布时间'}>
      {dateText}
    </span>
  )
}

/** 系统课没有封面图：用模块主题色渐变 + 模块名首字生成 */
export function GeneratedCover({
  char,
  from,
  to,
  durationText,
  dateText,
  dateOld,
}: CommonCoverProps & { char: string; from: string; to: string }) {
  return (
    <div
      className="cover cover--generated"
      style={{ backgroundImage: `linear-gradient(135deg, ${from} 0%, ${to} 100%)` }}
      aria-hidden="true"
    >
      <span className="cover__char">{char}</span>
      <CoverDate dateText={dateText} dateOld={dateOld} />
      <span className="cover__dur">{durationText}</span>
    </div>
  )
}

/** 专题课真实封面：失败自动重试 2 次，最终退化为渐变 + 首字 */
export function RemoteCover({
  src,
  alt,
  fallbackChar,
  from,
  to,
  durationText,
  dateText,
  dateOld,
}: CommonCoverProps & {
  src: string
  alt: string
  fallbackChar: string
  from: string
  to: string
}) {
  const [attempt, setAttempt] = useState(0)
  const failed = attempt > 2
  const handleError = () => {
    if (attempt >= 2) setAttempt(3)
    else window.setTimeout(() => setAttempt((value) => value + 1), 350)
  }
  // 重试时加 query 参数，绕过浏览器 / Service Worker 对失败请求的缓存
  const imageSrc = attempt === 0 ? src : `${src}${src.includes('?') ? '&' : '?'}retry=${attempt}`
  return (
    <div
      className="cover cover--remote"
      style={{ backgroundImage: `linear-gradient(135deg, ${from} 0%, ${to} 100%)` }}
    >
      {failed ? (
        <span className="cover__char" aria-hidden="true">
          {fallbackChar}
        </span>
      ) : (
        <img
          key={attempt}
          className="cover__img"
          src={imageSrc}
          alt={alt}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={handleError}
        />
      )}
      <CoverDate dateText={dateText} dateOld={dateOld} />
      <span className="cover__dur">{durationText}</span>
    </div>
  )
}
