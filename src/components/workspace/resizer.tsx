'use client'

import { useRef } from 'react'
import { cn } from '@/lib/utils'
import { SIDEBAR_MAX, SIDEBAR_MIN } from './prefs'

/** 사이드바 가장자리를 끌어서 너비 조절. 두 번 누르면 처음 너비로 */
export function Resizer({
  side,
  width,
  onWidth,
  defaultWidth,
  className,
}: {
  side: 'left' | 'right'
  width: number
  onWidth: (w: number) => void
  defaultWidth: number
  className?: string
}) {
  const start = useRef<{ x: number; w: number } | null>(null)
  const clamp = (w: number) => Math.round(Math.min(SIDEBAR_MAX, Math.max(SIDEBAR_MIN, w)))

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={side === 'left' ? '왼쪽 사이드바 너비' : '오른쪽 사이드바 너비'}
      aria-valuenow={width}
      aria-valuemin={SIDEBAR_MIN}
      aria-valuemax={SIDEBAR_MAX}
      tabIndex={0}
      onPointerDown={(e) => {
        e.preventDefault()
        e.currentTarget.setPointerCapture(e.pointerId)
        start.current = { x: e.clientX, w: width }
      }}
      onPointerMove={(e) => {
        if (!start.current) return
        const dx = e.clientX - start.current.x
        onWidth(clamp(start.current.w + (side === 'left' ? dx : -dx)))
      }}
      onPointerUp={() => {
        start.current = null
      }}
      onDoubleClick={() => onWidth(defaultWidth)}
      onKeyDown={(e) => {
        const step = e.shiftKey ? 40 : 12
        if (e.key === 'ArrowLeft') onWidth(clamp(width + (side === 'left' ? -step : step)))
        if (e.key === 'ArrowRight') onWidth(clamp(width + (side === 'left' ? step : -step)))
      }}
      className={cn(
        'group relative z-10 w-1 shrink-0 cursor-col-resize touch-none outline-none max-md:hidden',
        className,
      )}
    >
      <span className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-line transition-colors group-hover:w-[3px] group-hover:bg-accent/50 group-focus-visible:w-[3px] group-focus-visible:bg-accent" />
    </div>
  )
}
