'use client'

import { FileText, StickyNote } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { displayThought } from '@/lib/keyword'
import { useWs } from './context'

const DELAY = 450
const MAX = 260

/**
 * 미리 보기를 붙일 곳에는 data-preview="노트 id"를 단다.
 * 링크 미리 보기: [[링크]], 왼쪽 노트 목록, 오른쪽 링크 목록 위에 마우스를 잠시 올리면
 * 노트 앞부분을 작은 창으로 보여 준다 (옵시디언의 Page preview). 누르지 않고 내용을 확인한다.
 * 마우스가 있는 기기에서만 (휴대폰은 누르면 바로 열린다)
 */
export function LinkPreview() {
  const ws = useWs()
  const [shown, setShown] = useState<{ id: string; x: number; y: number; above: boolean } | null>(null)
  const timer = useRef<number | null>(null)
  const over = useRef(false)

  useEffect(() => {
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return
    const clear = () => {
      if (timer.current) window.clearTimeout(timer.current)
      timer.current = null
    }
    const onOver = (e: PointerEvent) => {
      const el = (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-preview]')
      if (!el) return
      const id = el.dataset.preview
      if (!id) return
      clear()
      timer.current = window.setTimeout(() => {
        const r = el.getBoundingClientRect()
        const above = r.bottom + 220 > window.innerHeight
        setShown({ id, x: Math.min(r.left, window.innerWidth - 340), y: above ? r.top - 8 : r.bottom + 6, above })
      }, DELAY)
    }
    const onOut = (e: PointerEvent) => {
      const el = (e.target as HTMLElement | null)?.closest('[data-preview]')
      if (!el) return
      clear()
      // 미리 보기 창으로 옮겨 가는 틈을 준다
      window.setTimeout(() => {
        if (!over.current) setShown(null)
      }, 120)
    }
    const hide = () => {
      clear()
      setShown(null)
    }
    document.addEventListener('pointerover', onOver)
    document.addEventListener('pointerout', onOut)
    document.addEventListener('pointerdown', hide)
    window.addEventListener('scroll', hide, true)
    window.addEventListener('keydown', hide)
    return () => {
      clear()
      document.removeEventListener('pointerover', onOver)
      document.removeEventListener('pointerout', onOut)
      document.removeEventListener('pointerdown', hide)
      window.removeEventListener('scroll', hide, true)
      window.removeEventListener('keydown', hide)
    }
  }, [])

  if (!shown) return null
  const f = ws.model.byId.get(shown.id)
  if (!f) return null
  const raw = displayThought(f.kind === 'keyword' ? f.body : f.text).trim()
  const text = raw.length > MAX ? `${raw.slice(0, MAX)}…` : raw
  const back = ws.model.backlinks.get(f.id)?.length ?? 0
  const Icon = f.kind === 'thought' ? StickyNote : FileText

  return (
    <div
      role="tooltip"
      onPointerEnter={() => (over.current = true)}
      onPointerLeave={() => {
        over.current = false
        setShown(null)
      }}
      className="pointer-events-auto fixed z-[65] w-80 rounded-lg border border-line bg-raised p-3 shadow-[0_12px_32px_rgb(var(--shadow)/0.16)]"
      style={{ left: Math.max(8, shown.x), top: shown.y, transform: shown.above ? 'translateY(-100%)' : undefined }}
    >
      <p className="flex items-center gap-1.5 text-sm font-semibold text-ink">
        <Icon className="size-3.5 shrink-0 text-ink-2" strokeWidth={1.75} aria-hidden />
        <span className="truncate">{f.kind === 'keyword' ? f.text : '메모'}</span>
      </p>
      <p className="mt-1.5 whitespace-pre-line text-[13px] leading-relaxed text-ink-2">
        {text || (f.kind === 'keyword' ? '아직 본문이 없어요.' : '')}
      </p>
      <p className="mt-2 text-[11px] text-ink-3">
        {f.createdBy.name} · 백링크 {back}
      </p>
    </div>
  )
}
