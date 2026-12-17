import type { CalEvent, EventInput } from './types'

/** 일정 입력값 정리 (팀 모드와 같은 규칙) */
export function cleanEvent(input: EventInput): EventInput {
  const title = input.title.trim().slice(0, 60)
  if (!title) throw new Error('일정 이름을 적어 주세요.')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) throw new Error('날짜를 골라 주세요.')
  const time = (v: string | null) => (v && /^\d{2}:\d{2}$/.test(v) ? v : null)
  return {
    date: input.date,
    start: time(input.start),
    end: time(input.end),
    title,
    place: input.place.trim().slice(0, 60),
    memo: input.memo.trim().slice(0, 500),
  }
}

/** 일정을 시간 순서로: 하루 종일 일정이 먼저 */
export function byTime(a: CalEvent, b: CalEvent): number {
  return a.date.localeCompare(b.date) || (a.start ?? '').localeCompare(b.start ?? '') || a.createdAt - b.createdAt
}

/** '14:30–17:20' 또는 '하루 종일' */
export function timeLabel(e: CalEvent): string {
  if (!e.start) return '하루 종일'
  return e.end ? `${e.start}–${e.end}` : e.start
}
