'use client'

import { Check, X } from 'lucide-react'
import { useState, type KeyboardEvent } from 'react'
import { Input } from '@/components/ui/input'
import { cleanKeyword, KEYWORD_MAX, keywordKey, renameWikiLinks } from '@/lib/keyword'
import { cn } from '@/lib/utils'
import { useWs } from './context'

/**
 * 개념 노트 제목 바꾸기 (사용자 요청, 2026-12-13).
 * 노트 id는 그대로라 선·백링크·고정·탭은 그대로 이어진다. 예전 이름은 노트에 남아 예전 [[링크]]도 이어진다.
 * 다른 개념 노트 본문의 [[예전 이름]]은 새 이름으로 바꿔 준다 (옵시디언처럼). 일지·피드백처럼 쓴 사람만 고치는 글은 예전 이름 그대로 이어진다.
 */
export function useRenameNote() {
  const ws = useWs()
  return async (id: string, raw: string): Promise<boolean> => {
    const f = ws.model.byId.get(id)
    const title = cleanKeyword(raw)
    if (!f || f.kind !== 'keyword' || !keywordKey(title) || title === f.text) return true
    const other = ws.model.byId.get(ws.model.idOf(title))
    if (other && other.id !== id) {
      ws.say(`‘${other.text}’ 노트가 이미 그 이름을 써요.`, "error")
      return false
    }
    const oldTitle = f.text
    return ws.run(async () => {
      await ws.store.renameNote(ws.user, id, title)
      for (const g of ws.model.fragments) {
        if (g.kind !== 'keyword' || !g.body) continue
        const next = renameWikiLinks(g.body, oldTitle, title)
        if (next !== g.body) await ws.store.updateBody(ws.user, g.id, next)
      }
    }, '제목을 바꿨어요')
  }
}

/** 제목 고치는 칸. Enter 저장, Esc 그만두기 */
export function TitleInput({ id, onDone, className }: { id: string; onDone: () => void; className?: string }) {
  const ws = useWs()
  const rename = useRenameNote()
  const f = ws.model.byId.get(id)
  const [value, setValue] = useState(f?.text ?? '')
  const [busy, setBusy] = useState(false)
  if (!f) return null
  const submit = async () => {
    if (busy) return
    setBusy(true)
    const ok = await rename(id, value)
    setBusy(false)
    if (ok) onDone()
  }
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return
    if (e.key === 'Enter') {
      e.preventDefault()
      void submit()
    }
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      onDone()
    }
  }
  return (
    <span className={cn('flex min-w-0 flex-1 items-center gap-1', className)}>
      <Input
        autoFocus
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={onKeyDown}
        onFocus={(e) => e.currentTarget.select()}
        maxLength={KEYWORD_MAX}
        aria-label={`${f.text} 새 제목`}
        className="h-8 min-w-0 flex-1"
      />
      <button type="button" onClick={() => void submit()} disabled={busy || !keywordKey(value)} aria-label="제목 저장" className="grid size-7 shrink-0 place-items-center rounded text-accent hover:bg-accent-soft disabled:opacity-40">
        <Check className="size-4" strokeWidth={1.75} />
      </button>
      <button type="button" onClick={onDone} aria-label="그만두기" className="grid size-7 shrink-0 place-items-center rounded text-ink-2 hover:bg-hover">
        <X className="size-4" strokeWidth={1.75} />
      </button>
    </span>
  )
}
