'use client'

import { MessageSquareText, NotebookPen, StickyNote, X, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/input'
import { dayTitle, journalId, todayKey } from '@/lib/dates'
import { THOUGHT_MAX, displayThought } from '@/lib/keyword'
import { throwFragment } from '@/lib/store/actions'
import type { Person } from '@/lib/types'
import { cn } from '@/lib/utils'
import { EventSelect, PersonSelect } from './bits'
import { useWs, type ComposeKind } from './context'

const KINDS: { id: ComposeKind; label: string; icon: LucideIcon }[] = [
  { id: 'journal', label: '오늘 일지', icon: NotebookPen },
  { id: 'feedback', label: '피드백', icon: MessageSquareText },
  { id: 'memo', label: '메모', icon: StickyNote },
]

/**
 * 바로 쓰기 (휴대폰 +, 사용자 결정 2026-12-15): 훈련 중·직후에 두 번 눌러 쓴다.
 * 일지는 오늘 내 일지를 열고, 피드백과 메모는 이 창에서 바로 남긴다
 */
export function ComposeSheet({ kind, onKind, onClose }: { kind: ComposeKind; onKind: (k: ComposeKind) => void; onClose: () => void }) {
  const ws = useWs()
  const today = todayKey()
  const mine = ws.model.journalById.get(journalId(today, ws.user.uid))

  return (
    <>
      <div className="fixed inset-0 z-[55] bg-black/20" onPointerDown={onClose} />
      <div
        role="dialog"
        aria-label="바로 쓰기"
        onKeyDown={(e) => e.key === 'Escape' && onClose()}
        className="fixed inset-x-0 bottom-0 z-[60] max-h-[88dvh] overflow-y-auto rounded-t-2xl border-t border-line bg-raised p-4 pb-[calc(1rem+var(--safe-bottom))] shadow-xl md:inset-x-auto md:left-1/2 md:w-[28rem] md:-translate-x-1/2"
      >
        <div className="flex items-center gap-2">
          <div role="tablist" aria-label="무엇을 쓸까요" className="flex flex-1 rounded-lg border border-line p-0.5 text-sm">
            {KINDS.map((k) => (
              <button
                key={k.id}
                type="button"
                role="tab"
                aria-selected={kind === k.id}
                onClick={() => onKind(k.id)}
                className={cn('flex flex-1 items-center justify-center gap-1.5 rounded-md py-2', kind === k.id ? 'bg-accent-soft font-semibold text-accent' : 'text-ink-2')}
              >
                <k.icon className="size-4" strokeWidth={1.75} aria-hidden />
                {k.label}
              </button>
            ))}
          </div>
          <button type="button" onClick={onClose} aria-label="닫기" className="rounded-md p-2 text-ink-3 hover:text-ink">
            <X className="size-4" strokeWidth={1.75} />
          </button>
        </div>

        {kind === 'journal' && (
          <div className="mt-4 space-y-3 text-sm">
            <p className="text-ink-2">
              {dayTitle(today)} 내 일지를 {mine ? '이미 썼어요. 이어서 고칠 수 있어요.' : '아직 안 썼어요. 그날 일정의 훈련이 미리 들어가 있어요.'}
            </p>
            <Button
              className="w-full"
              onClick={() => {
                onClose()
                ws.open({ kind: 'journal', date: today, uid: ws.user.uid })
              }}
            >
              <NotebookPen strokeWidth={1.75} />
              {mine ? '오늘 일지 열기' : '오늘 일지 쓰기'}
            </Button>
          </div>
        )}
        {kind === 'feedback' && <QuickFeedback onDone={onClose} />}
        {kind === 'memo' && <QuickMemo onDone={onClose} />}
      </div>
    </>
  )
}

function QuickFeedback({ onDone }: { onDone: () => void }) {
  const ws = useWs()
  const today = todayKey()
  const [to, setTo] = useState<Person | null>(null)
  const [eventId, setEventId] = useState<string | null>(() => ws.model.events.find((e) => e.date === today)?.id ?? null)
  const [body, setBody] = useState('')
  const [busy, setBusy] = useState(false)
  const ok = Boolean(to && body.trim())

  const save = async () => {
    if (!to || !body.trim() || busy) return
    setBusy(true)
    const done = await ws.run(() => ws.store.addFeedback(ws.user, { date: today, to, eventId, body }).then(() => undefined), '피드백을 남겼어요')
    setBusy(false)
    if (!done) return
    void ws.store.notify(ws.user, { kind: 'feedback', to: to.uid, title: `${ws.user.name}님이 피드백을 남겼어요`, body: displayThought(body).slice(0, 120) })
    onDone()
  }

  return (
    <form
      className="mt-4 space-y-2.5 text-sm"
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
    >
      <div className="flex flex-wrap gap-2">
        <PersonSelect value={to?.uid ?? ''} onChange={setTo} label="누구에게" exclude={ws.user.uid} placeholder="누구에게" />
        <EventSelect date={today} value={eventId} onChange={setEventId} />
      </div>
      <Textarea value={body} onChange={(e) => setBody(e.target.value)} rows={5} maxLength={2000} placeholder="들은 말, 해 준 말을 한 줄이라도 남겨요" aria-label="피드백" />
      <Button type="submit" className="w-full" disabled={!ok || busy}>
        피드백 남기기
      </Button>
      <p className="text-xs text-ink-3">자세히 고치거나 지우는 건 피드백 보관함에서 해요.</p>
    </form>
  )
}

function QuickMemo({ onDone }: { onDone: () => void }) {
  const ws = useWs()
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)

  const save = async () => {
    if (!text.trim() || busy) return
    setBusy(true)
    const done = await ws.run(async () => {
      await throwFragment(ws.store, ws.user, 'thought', text)
    }, '던졌어요')
    setBusy(false)
    if (done) onDone()
  }

  return (
    <form
      className="mt-4 space-y-2.5 text-sm"
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
    >
      <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={4} maxLength={THOUGHT_MAX} placeholder="떠오른 생각을 적어요. [[개념]]을 쓰면 그 노트와 이어져요" aria-label="메모" />
      <Button type="submit" className="w-full" disabled={!text.trim() || busy}>
        메모 던지기
      </Button>
    </form>
  )
}
