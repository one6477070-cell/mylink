'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/input'
import { todayKey } from '@/lib/dates'
import { displayThought } from '@/lib/keyword'
import type { Person } from '@/lib/types'
import { EventSelect, PersonSelect } from './bits'
import { useWs } from './context'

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
