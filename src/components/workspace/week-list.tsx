'use client'

import { Clock, MapPin } from 'lucide-react'
import { addDays, todayKey, weekday } from '@/lib/dates'
import { byTime, timeLabel } from '@/lib/events'
import { findWikiLinks } from '@/lib/keyword'
import type { CalEvent } from '@/lib/types'
import { cn } from '@/lib/utils'
import { useWs } from './context'

/** 'MM.DD (요일)' + 오늘·내일 */
export function dayLabel(date: string): string {
  const today = todayKey()
  const tag = date === today ? ' · 오늘' : date === addDays(today, 1) ? ' · 내일' : ''
  return `${Number(date.slice(5, 7))}.${Number(date.slice(8))} (${weekday(date)})${tag}`
}

/** 일정 한 줄: 시간·장소·이름, 메모의 [[훈련]]은 눌러서 노트로 */
export function EventRow({ e, compact = false }: { e: CalEvent; compact?: boolean }) {
  const ws = useWs()
  const trainings = findWikiLinks(e.memo)
  return (
    <div className={cn('rounded-lg border border-line bg-raised', compact ? 'px-3 py-2' : 'px-3.5 py-3')}>
      <button type="button" onClick={() => ws.open({ kind: 'calendar', date: e.date })} className="block w-full text-left">
        <span className="block font-semibold text-ink">{e.title}</span>
        <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[13px] text-ink-2">
          <span className="inline-flex items-center gap-1">
            <Clock className="size-3.5" strokeWidth={1.75} aria-hidden />
            {timeLabel(e)}
          </span>
          {e.place && (
            <span className="inline-flex items-center gap-1">
              <MapPin className="size-3.5" strokeWidth={1.75} aria-hidden />
              {e.place}
            </span>
          )}
        </span>
      </button>
      {trainings.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {trainings.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => ws.openTitle(t)}
              data-preview={ws.model.byId.has(ws.model.idOf(t)) ? ws.model.idOf(t) : undefined}
              className="rounded-full border border-line bg-surface px-2.5 py-0.5 text-[13px] text-accent"
            >
              {t}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/** 며칠 치 일정 목록 (휴대폰 캘린더 '이번 주', 오늘 화면). 일정 없는 날은 건너뛴다 */
export function WeekList({ from, days = 7, skipToday = false }: { from: string; days?: number; skipToday?: boolean }) {
  const ws = useWs()
  const dates = Array.from({ length: days }, (_, i) => addDays(from, i)).filter((d) => !(skipToday && d === todayKey()))
  const rows = dates.map((d) => ({ d, events: ws.model.events.filter((e) => e.date === d).sort(byTime), journals: ws.model.journals.filter((j) => j.date === d).length }))
  const shown = rows.filter((r) => r.events.length > 0 || r.journals > 0)
  if (shown.length === 0) return <p className="rounded-lg border border-dashed border-line px-3.5 py-4 text-sm text-ink-3">이 기간에는 일정이 없어요.</p>
  return (
    <ol className="space-y-4">
      {shown.map((r) => (
        <li key={r.d}>
          <div className="mb-1.5 flex items-baseline gap-2">
            <h3 className={cn('text-sm font-semibold', r.d === todayKey() ? 'text-accent' : 'text-ink')}>{dayLabel(r.d)}</h3>
            {r.journals > 0 && (
              <button type="button" onClick={() => ws.open({ kind: 'calendar', date: r.d })} className="text-xs text-ink-3">
                일지 {r.journals}편
              </button>
            )}
          </div>
          <div className="space-y-2">
            {r.events.map((e) => (
              <EventRow key={e.id} e={e} compact />
            ))}
          </div>
        </li>
      ))}
    </ol>
  )
}
