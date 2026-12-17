/** 날짜는 'YYYY-MM-DD' 글자로 다룬다 (보는 사람의 기기 시간 기준) */

const pad = (n: number) => String(n).padStart(2, '0')

export function dateKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function todayKey(): string {
  return dateKey(new Date())
}

/** 'YYYY-MM-DD' → 그날 정오의 Date (시간대 경계에서 하루 밀리지 않게) */
export function fromKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d, 12)
}

export function addDays(key: string, n: number): string {
  const d = fromKey(key)
  d.setDate(d.getDate() + n)
  return dateKey(d)
}

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']

export function weekday(key: string): string {
  return WEEKDAYS[fromKey(key).getDay()]
}

/** '2026-12-10 (목)' */
export function dayTitle(key: string): string {
  return `${key} (${weekday(key)})`
}

export function isDateKey(v: unknown): v is string {
  return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)
}

/** 달력 한 장: 그 달 1일이 든 주의 일요일부터 6주 */
export function monthGrid(year: number, month: number): string[] {
  const first = new Date(year, month, 1, 12)
  const start = new Date(first)
  start.setDate(1 - first.getDay())
  return Array.from({ length: 42 }, (_, i) => {
    const d = new Date(start)
    d.setDate(start.getDate() + i)
    return dateKey(d)
  })
}

export function journalId(date: string, uid: string): string {
  return `${date}__${uid}`
}
