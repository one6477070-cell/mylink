'use client'

import { FilePlus2, FileText, StickyNote } from 'lucide-react'
import { useMemo, useState } from 'react'
import { fragmentLabel } from '@/lib/graph'
import { cleanKeyword, displayThought, keywordId, keywordKey, matchesQuery } from '@/lib/keyword'
import { cn } from '@/lib/utils'
import { useWs } from './context'

/** 빠른 전환 (⌘O): 제목으로 노트를 열고, 없으면 새로 만든다 */
export function QuickSwitcher({ onClose }: { onClose: () => void }) {
  const ws = useWs()
  const [q, setQ] = useState('')
  const [index, setIndex] = useState(0)
  const query = q.trim()

  const results = useMemo(() => {
    const list = ws.model.fragments.filter((f) =>
      query ? matchesQuery(f.kind === 'thought' ? displayThought(f.text) : f.text, query) : f.kind === 'keyword',
    )
    // 최근에 바뀐 것부터
    return list.sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 8)
  }, [ws.model, query])

  const canCreate = Boolean(keywordKey(query) && !ws.model.byId.has(keywordId(query)))
  const rows = [...results.map((f) => ({ kind: 'open' as const, id: f.id })), ...(canCreate ? [{ kind: 'create' as const, id: '' }] : [])]
  const current = Math.min(index, Math.max(rows.length - 1, 0))

  const choose = (i: number) => {
    const row = rows[i]
    if (!row) return
    onClose()
    if (row.kind === 'open') ws.open({ kind: 'note', id: row.id })
    else ws.openTitle(cleanKeyword(query))
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-start bg-black/10 px-4 pt-[12vh]" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-label="노트 찾기" className="w-full max-w-lg overflow-hidden rounded-xl border border-line bg-raised shadow-[0_24px_64px_rgb(40_30_20/0.2)] md:ml-[18vw]">
        <input
          autoFocus
          value={q}
          onChange={(e) => {
            setQ(e.target.value)
            setIndex(0)
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing || e.keyCode === 229) return
            if (e.key === 'Escape') onClose()
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              setIndex((i) => Math.min(i + 1, rows.length - 1))
            }
            if (e.key === 'ArrowUp') {
              e.preventDefault()
              setIndex((i) => Math.max(i - 1, 0))
            }
            if (e.key === 'Enter') {
              e.preventDefault()
              choose(current)
            }
          }}
          placeholder="노트 이름을 적어요. 없으면 새로 만들어요"
          aria-label="노트 이름"
          className="h-12 w-full border-b border-line bg-transparent px-4 text-base text-ink outline-none placeholder:text-ink-3"
        />
        <ul className="max-h-[50vh] overflow-y-auto p-1.5">
          {rows.map((row, i) => {
            const f = row.kind === 'open' ? ws.model.byId.get(row.id) : null
            const Icon = row.kind === 'create' ? FilePlus2 : f?.kind === 'thought' ? StickyNote : FileText
            return (
              <li key={row.kind + row.id}>
                <button
                  type="button"
                  onPointerEnter={() => setIndex(i)}
                  onClick={() => choose(i)}
                  className={cn('flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-sm', i === current ? 'bg-accent-soft text-ink' : 'text-ink')}
                >
                  <Icon className="size-4 shrink-0 text-ink-2" strokeWidth={1.75} aria-hidden />
                  <span className="truncate">{row.kind === 'create' ? `‘${cleanKeyword(query)}’ 새 노트 만들기` : f && fragmentLabel(f, 60)}</span>
                </button>
              </li>
            )
          })}
          {rows.length === 0 && <li className="px-3 py-2 text-sm text-ink-3">맞는 노트가 없어요</li>}
        </ul>
        <p className="border-t border-line px-4 py-2 text-xs text-ink-3">↑↓ 고르기 · Enter 열기 · Esc 닫기</p>
      </div>
    </div>
  )
}
