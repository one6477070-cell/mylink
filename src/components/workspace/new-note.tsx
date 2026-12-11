'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input, Textarea } from '@/components/ui/input'
import { throwFragment } from '@/lib/store/actions'
import { cleanKeyword, KEYWORD_MAX, keywordKey, THOUGHT_MAX } from '@/lib/keyword'
import { cn } from '@/lib/utils'
import { useWs } from './context'

/** 새 노트: 개념 노트(제목) 또는 메모(짧은 생각) */
export function NewNoteDialog({ onClose }: { onClose: () => void }) {
  const ws = useWs()
  const [kind, setKind] = useState<'keyword' | 'thought'>('keyword')
  const [text, setText] = useState('')
  const ok = kind === 'keyword' ? Boolean(keywordKey(text)) : Boolean(text.trim())

  const submit = async () => {
    if (!ok) return
    if (kind === 'keyword') {
      onClose()
      ws.openTitle(cleanKeyword(text))
      return
    }
    let id = ''
    const done = await ws.run(async () => {
      id = await throwFragment(ws.store, ws.user, 'thought', text)
    }, '던졌어요')
    if (done) {
      onClose()
      ws.open({ kind: 'note', id })
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-start bg-black/10 px-4 pt-[12vh]" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <form
        role="dialog"
        aria-label="새 노트"
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
        onKeyDown={(e) => e.key === 'Escape' && onClose()}
        className="w-full max-w-lg rounded-xl border border-line bg-raised p-4 shadow-[0_24px_64px_rgb(var(--shadow)/0.2)] md:ml-[18vw]"
      >
        <div role="tablist" aria-label="노트 종류" className="flex w-fit rounded-lg border border-line p-0.5 text-sm">
          {(
            [
              ['keyword', '개념 노트'],
              ['thought', '메모'],
            ] as const
          ).map(([v, label]) => (
            <button
              key={v}
              type="button"
              role="tab"
              aria-selected={kind === v}
              onClick={() => setKind(v)}
              className={cn('rounded-md px-3 py-1', kind === v ? 'bg-accent-soft font-semibold text-accent' : 'text-ink-2 hover:text-ink')}
            >
              {label}
            </button>
          ))}
        </div>
        <p className="mt-3 text-[13px] text-ink-2">
          {kind === 'keyword' ? '개념 이름이 노트 제목이 돼요. 같은 이름이 있으면 그 노트를 열어요.' : '스치는 생각을 짧게. [[개념]]을 적으면 그 노트와 이어져요.'}
        </p>
        {kind === 'keyword' ? (
          <Input autoFocus value={text} onChange={(e) => setText(e.target.value)} maxLength={KEYWORD_MAX} placeholder="예: 주어진 상황" aria-label="개념 이름" className="mt-2" />
        ) : (
          <Textarea
            autoFocus
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                e.preventDefault()
                void submit()
              }
            }}
            maxLength={THOUGHT_MAX}
            rows={4}
            placeholder="예: [[정서 기억]]은 떠올리는 게 아니라 감각에서 시작하는 것 같다"
            aria-label="메모"
            className="mt-2"
          />
        )}
        <div className="mt-3 flex items-center gap-2">
          <Button type="submit" size="sm" disabled={!ok}>
            {kind === 'keyword' ? '만들기' : '던지기'}
          </Button>
          <Button size="sm" variant="ghost" onClick={onClose}>
            그만두기
          </Button>
        </div>
      </form>
    </div>
  )
}
