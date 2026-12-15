'use client'

import { StickyNote, X } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/input'
import { todayKey } from '@/lib/dates'
import { THOUGHT_MAX, displayThought } from '@/lib/keyword'
import { throwFragment } from '@/lib/store/actions'
import type { Person } from '@/lib/types'
import { EventSelect, PersonSelect } from './bits'
import { useWs } from './context'

/**
 * 메모 던지기 창 (휴대폰 '오늘'에서 연다).
 * 예전 위쪽 + 바로 쓰기(일지·피드백·메모)는 '오늘' 화면이 맡게 되어 뺐다 (사용자 요청 2026-12-15):
 * 일지는 '오늘'의 일지 쓰기, 피드백은 '오늘'의 오늘의 피드백 칸에서 바로 쓴다
 */
export function MemoSheet({ onClose }: { onClose: () => void }) {
  return (
    <>
      <div className="fixed inset-0 z-[55] bg-black/20" onPointerDown={onClose} />
      <div
        role="dialog"
        aria-label="메모 던지기"
        onKeyDown={(e) => e.key === 'Escape' && onClose()}
        className="fixed inset-x-0 bottom-0 z-[60] max-h-[88dvh] overflow-y-auto rounded-t-2xl border-t border-line bg-raised p-4 pb-[calc(1rem+var(--safe-bottom))] shadow-xl md:inset-x-auto md:left-1/2 md:w-[28rem] md:-translate-x-1/2"
      >
        <div className="flex items-center gap-2">
          <h2 className="flex flex-1 items-center gap-1.5 text-sm font-semibold text-ink">
            <StickyNote className="size-4 text-ink-2" strokeWidth={1.75} aria-hidden />
            메모 던지기
          </h2>
          <button type="button" onClick={onClose} aria-label="닫기" className="rounded-md p-2 text-ink-3 hover:text-ink">
            <X className="size-4" strokeWidth={1.75} />
          </button>
        </div>
        <QuickMemo onDone={onClose} />
      </div>
    </>
  )
}

/** 오늘의 피드백: '오늘' 화면에서 바로 쓴다. 날짜는 늘 오늘 (사용자 요청 2026-12-15) */
export function TodayFeedback() {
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
    setBody('')
    setTo(null)
  }

  return (
    <form
      className="space-y-2.5 rounded-xl border border-line bg-raised p-3.5 text-sm"
      aria-label="오늘의 피드백"
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
    >
      <div className="flex flex-wrap gap-2">
        <PersonSelect value={to?.uid ?? ''} onChange={setTo} label="누구에게" exclude={ws.user.uid} placeholder="누구에게" />
        <EventSelect date={today} value={eventId} onChange={setEventId} />
      </div>
      <Textarea value={body} onChange={(e) => setBody(e.target.value)} rows={4} maxLength={2000} placeholder="들은 말, 해 준 말을 한 줄이라도 남겨요" aria-label="피드백" />
      <Button type="submit" className="w-full" disabled={!ok || busy}>
        피드백 남기기
      </Button>
      <p className="text-xs text-ink-3">남긴 피드백은 피드백 보관함에 쌓이고, 거기서 읽고 댓글을 달아요.</p>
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
