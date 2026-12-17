import type { CalEvent } from './types'

/*
 * 구글 캘린더 구독 주소 (사용자 결정 2026-12-13: 한쪽 방향).
 * 팀 지도의 일정을 spaces/{id}/feeds/{열쇠} 한 장에 사본으로 두고(열쇠를 아는 사람만 읽힘),
 * /api/calendar/{열쇠}가 그 사본을 iCalendar(.ics)로 내준다. 구글 캘린더는 이 주소를 몇 시간마다 다시 읽는다.
 */

/** 구독 사본에 담는 일정 (누가 썼는지는 빼고) */
export type FeedEvent = Pick<CalEvent, 'id' | 'date' | 'start' | 'end' | 'title' | 'place' | 'memo'>

/** 주소 열쇠: 영문·숫자 32자 */
export const FEED_KEY = /^[A-Za-z0-9]{32}$/
/** 사본 한 장에 담는 일정 수 (문서 크기 1MB를 넘지 않게) */
export const FEED_MAX = 800

export function newFeedKey(): string {
  const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  return Array.from(bytes, (b) => abc[b % abc.length]).join('')
}

/** 사본에 넣을 일정: 지난 3달부터, 가까운 날짜 순으로 최대 FEED_MAX개 */
export function toFeedEvents(events: CalEvent[], today: string): FeedEvent[] {
  const from = shiftDate(today, -92)
  return events
    .filter((e) => e.date >= from)
    .sort((a, b) => a.date.localeCompare(b.date) || (a.start ?? '').localeCompare(b.start ?? ''))
    .slice(0, FEED_MAX)
    .map(({ id, date, start, end, title, place, memo }) => ({ id, date, start, end, title, place, memo }))
}

function shiftDate(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/** iCalendar 글자: 역슬래시·쉼표·쌍반점·줄바꿈을 감싼다 */
function text(v: string): string {
  return v.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')
}

/** 한 줄은 75바이트까지 (한글이 중간에 잘리지 않게 글자 단위로 접는다) */
function fold(line: string): string {
  const enc = new TextEncoder()
  const out: string[] = []
  let cur = ''
  let size = 0
  for (const ch of line) {
    const n = enc.encode(ch).length
    if (size + n > (out.length ? 74 : 75)) {
      out.push(cur)
      cur = ''
      size = 0
    }
    cur += ch
    size += n
  }
  out.push(cur)
  return out.join('\r\n ')
}

const compact = (date: string) => date.replace(/-/g, '')
const clock = (t: string) => `${t.replace(':', '')}00`

/** 끝 시각이 없거나 시작보다 앞이면 한 시간짜리로 */
function endOf(e: FeedEvent): { date: string; time: string } {
  const start = e.start as string
  if (e.end && e.end > start) return { date: e.date, time: e.end }
  const [h, m] = start.split(':').map(Number)
  if (h + 1 >= 24) return { date: shiftDate(e.date, 1), time: `00:${String(m).padStart(2, '0')}` }
  return { date: e.date, time: `${String(h + 1).padStart(2, '0')}:${String(m).padStart(2, '0')}` }
}

/** [[링크]]는 글자만 남긴다 (구글 캘린더에서는 링크를 탈 수 없으니) */
const plain = (memo: string) => memo.replace(/\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]+))?\]\]/g, (_m, a: string, b?: string) => b ?? a)

export function buildIcs(opts: { name: string; events: FeedEvent[]; stamp: number; site: string }): string {
  const stamp = new Date(opts.stamp).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//yeongyeol-jido//calendar//KO',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${text(opts.name)}`,
    'X-WR-TIMEZONE:Asia/Seoul',
    'REFRESH-INTERVAL;VALUE=DURATION:PT1H',
    'X-PUBLISHED-TTL:PT1H',
    'BEGIN:VTIMEZONE',
    'TZID:Asia/Seoul',
    'BEGIN:STANDARD',
    'DTSTART:19700101T000000',
    'TZOFFSETFROM:+0900',
    'TZOFFSETTO:+0900',
    'TZNAME:KST',
    'END:STANDARD',
    'END:VTIMEZONE',
  ]
  for (const e of opts.events) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(e.date) || !e.title) continue
    lines.push('BEGIN:VEVENT', `UID:${e.id}@yeongyeol-jido`, `DTSTAMP:${stamp}`)
    if (e.start && /^\d{2}:\d{2}$/.test(e.start)) {
      const end = endOf(e)
      lines.push(`DTSTART;TZID=Asia/Seoul:${compact(e.date)}T${clock(e.start)}`, `DTEND;TZID=Asia/Seoul:${compact(end.date)}T${clock(end.time)}`)
    } else {
      lines.push(`DTSTART;VALUE=DATE:${compact(e.date)}`, `DTEND;VALUE=DATE:${compact(shiftDate(e.date, 1))}`)
    }
    lines.push(`SUMMARY:${text(e.title)}`)
    if (e.place) lines.push(`LOCATION:${text(e.place)}`)
    const memo = plain(e.memo ?? '').trim()
    lines.push(`DESCRIPTION:${text([memo, `스터디 지도에서 보기: ${opts.site}`].filter(Boolean).join('\n\n'))}`)
    lines.push('END:VEVENT')
  }
  lines.push('END:VCALENDAR')
  return lines.map(fold).join('\r\n') + '\r\n'
}
