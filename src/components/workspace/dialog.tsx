'use client'

import { X } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'

/** 가운데 위로 뜨는 작은 창. 바깥을 누르거나 Esc로 닫는다 */
export function Dialog({ title, onClose, children, wide = false }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-[60] flex items-start bg-black/10 px-4 pt-[10vh]" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`flex max-h-[78vh] w-full flex-col rounded-xl border border-line bg-raised shadow-[0_24px_64px_rgb(var(--shadow)/0.2)] md:ml-[18vw] ${wide ? 'max-w-2xl' : 'max-w-lg'}`}
      >
        <div className="flex items-center gap-2 border-b border-line px-4 py-3">
          <p className="flex-1 font-semibold text-ink">{title}</p>
          <Button size="icon" variant="ghost" className="size-7" aria-label="닫기" onClick={onClose}>
            <X />
          </Button>
        </div>
        <div className="thin-scroll min-h-0 flex-1 overflow-y-auto p-4">{children}</div>
      </div>
    </div>
  )
}
