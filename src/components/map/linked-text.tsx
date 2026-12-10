'use client'

import type { MapModel } from '@/lib/graph'
import { splitLinks } from '@/lib/keyword'

/**
 * 글 속 [[링크]]를 누를 수 있게 그린다.
 * 있는 노트면 열고, 아직 없는 노트면 점선으로 그려서 누르면 새로 던진다.
 */
export function LinkedText({
  text,
  model,
  onOpen,
  onCreate,
}: {
  text: string
  model: MapModel
  onOpen: (id: string) => void
  onCreate: (label: string) => void
}) {
  return (
    <>
      {splitLinks(text).map((p, i) => {
        if (p.type === 'text') return <span key={i}>{p.text}</span>
        const exists = model.byId.has(p.id)
        return (
          <button
            key={i}
            type="button"
            onClick={() => (exists ? onOpen(p.id) : onCreate(p.label))}
            title={exists ? `${p.label} 열기` : `${p.label}: 아직 없는 노트예요. 누르면 던져요`}
            className={
              exists
                ? 'font-semibold text-chalk underline decoration-white/50 underline-offset-[3px] hover:decoration-white'
                : 'text-chalk-dim underline decoration-dashed decoration-white/40 underline-offset-[3px] hover:text-chalk'
            }
          >
            {p.label}
          </button>
        )
      })}
    </>
  )
}
