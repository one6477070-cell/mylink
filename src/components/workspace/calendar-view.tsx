'use client'

import { CalendarSync, ChevronLeft, ChevronRight, Clock, LayoutDashboard, MapPin, MessageSquarePlus, MessageSquareText, NotebookPen, Pencil, Plus, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { addDays, dayTitle, fromKey, monthGrid, todayKey, weekday } from '@/lib/dates'
import { byTime, timeLabel } from '@/lib/events'
import { displayThought } from '@/lib/keyword'
import type { CalEvent, EventInput, Journal } from '@/lib/types'
import { cn } from '@/lib/utils'
import { FilterChip } from './bits'
import { CalendarFeedPanel } from './calendar-feed'
import { WeekList, dayLabel } from './week-list'
import { useWs } from './context'
import { LinkEditor } from './link-editor'
import { Markdown } from './markdown'

type Mode = 'week' | 'month' | 'archive'

/** 공유 캘린더: 달력(일정과 그날 일지) + 훈련 일지 모아보기 */
export function CalendarView({ date }: { date?: string }) {
  const ws = useWs()
  // 휴대폰은 '이번 주' 목록부터 (달력 칸이 작아 일정 이름이 안 보여서). 날짜를 정해 열면 달력
  const [mode, setMode] = useState<Mode>(ws.narrow && !date ? 'week' : 'month')
  const [feed, setFeed] = useState(false)
  return (
    <div className="thin-scroll h-full overflow-y-auto">
      <div className="px-4 pb-24 pt-6 md:px-10">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold tracking-tight text-ink">공유 캘린더</h1>
          <div role="tablist" aria-label="보기 방식" className="flex h-9 items-center rounded-lg border border-line bg-raised p-0.5">
            {(
              [
                ['week', '이번 주'],
                ['month', '달력'],
                ['archive', '일지 모아보기'],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={mode === value}
                onClick={() => setMode(value)}
                className={cn('h-full rounded-md px-3.5 text-sm', mode === value ? 'bg-accent-soft font-semibold text-accent' : 'text-ink-2 hover:text-ink')}
              >
                {label}
              </button>
            ))}
          </div>
          <Button type="button" variant="ghost" size="sm" aria-expanded={feed} onClick={() => setFeed(!feed)} className={cn(feed && 'text-accent')}>
            <CalendarSync className="size-4" strokeWidth={1.75} />
            구글 캘린더에 넣기
          </Button>
        </div>
        <p className="mt-1 text-sm text-ink-2">스터디 일정은 모두가 함께 보고, 훈련 일지는 날짜별로 쌓여요.</p>
        {feed && <CalendarFeedPanel onClose={() => setFeed(false)} />}
        <div className="mt-5">{mode === 'week' ? <Week /> : mode === 'month' ? <Month initial={date} /> : <Archive />}</div>
      </div>
    </div>
  )
}

/** 이번 주 목록: 오늘부터 7일씩, 일정 이름과 그날 훈련이 다 보이게 */
function Week() {
  const [offset, setOffset] = useState(0)
  const from = addDays(todayKey(), offset * 7)
  return (
    <div className="max-w-xl">
      <div className="mb-3 flex items-center gap-1">
        <h2 className="mr-1 text-lg font-semibold text-ink">{offset === 0 ? '오늘부터 7일' : `${dayLabel(from)}부터`}</h2>
        <Button size="icon" variant="ghost" aria-label="지난 7일" onClick={() => setOffset(offset - 1)}>
          <ChevronLeft />
        </Button>
        <Button size="icon" variant="ghost" aria-label="다음 7일" onClick={() => setOffset(offset + 1)}>
          <ChevronRight />
        </Button>
        {offset !== 0 && (
          <Button size="sm" variant="outline" onClick={() => setOffset(0)}>
            오늘
          </Button>
        )}
      </div>
      <WeekList from={from} days={7} />
      <p className="mt-4 text-xs text-ink-3">일정을 더하거나 고치려면 &lsquo;달력&rsquo;에서 날짜를 눌러요.</p>
    </div>
  )
}

function Month({ initial }: { initial?: string }) {
  const ws = useWs()
  const today = todayKey()
  const [cursor, setCursor] = useState(() => {
    const d = fromKey(initial ?? today)
    return { y: d.getFullYear(), m: d.getMonth() }
  })
  const [day, setDay] = useState(initial ?? today)
  const days = useMemo(() => monthGrid(cursor.y, cursor.m), [cursor])
  const eventsOn = useMemo(() => {
    const map = new Map<string, CalEvent[]>()
    for (const e of [...ws.model.events].sort(byTime)) map.set(e.date, [...(map.get(e.date) ?? []), e])
    return map
  }, [ws.model.events])
  const journalsOn = useMemo(() => {
    const map = new Map<string, Journal[]>()
    for (const j of ws.model.journals) map.set(j.date, [...(map.get(j.date) ?? []), j])
    return map
  }, [ws.model.journals])

  const move = (n: number) =>
    setCursor(({ y, m }) => {
      const d = new Date(y, m + n, 1)
      return { y: d.getFullYear(), m: d.getMonth() }
    })
  const goToday = () => {
    const d = fromKey(today)
    setCursor({ y: d.getFullYear(), m: d.getMonth() })
    setDay(today)
  }

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_21rem]">
      <section aria-label="달력">
        <div className="mb-2 flex items-center gap-1">
          <p className="mr-2 text-lg font-semibold text-ink">
            {cursor.y}년 {cursor.m + 1}월
          </p>
          <Button size="icon" variant="ghost" aria-label="지난달" onClick={() => move(-1)}>
            <ChevronLeft />
          </Button>
          <Button size="icon" variant="ghost" aria-label="다음 달" onClick={() => move(1)}>
            <ChevronRight />
          </Button>
          <Button size="sm" variant="outline" className="ml-1" onClick={goToday}>
            오늘
          </Button>
        </div>
        <div className="overflow-hidden rounded-lg border border-line bg-raised">
          <div className="grid grid-cols-7 border-b border-line text-center text-xs text-ink-3">
            {['일', '월', '화', '수', '목', '금', '토'].map((w) => (
              <div key={w} className="py-1.5">
                {w}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {days.map((key, i) => {
              const inMonth = fromKey(key).getMonth() === cursor.m
              const evs = eventsOn.get(key) ?? []
              const js = journalsOn.get(key) ?? []
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setDay(key)}
                  aria-pressed={key === day}
                  aria-label={`${dayTitle(key)}, 일정 ${evs.length}개, 일지 ${js.length}개`}
                  className={cn(
                    'flex min-h-[4.5rem] flex-col items-stretch gap-0.5 border-line p-1 text-left align-top md:min-h-[6.25rem] md:p-1.5',
                    i % 7 !== 6 && 'border-r',
                    i < 35 && 'border-b',
                    key === day ? 'bg-accent-soft/60' : 'hover:bg-hover',
                  )}
                >
                  <span
                    className={cn(
                      'flex size-6 items-center justify-center self-start rounded-full text-xs',
                      key === today ? 'bg-accent font-semibold text-on-accent' : inMonth ? 'text-ink' : 'text-ink-3/60',
                    )}
                  >
                    {Number(key.slice(8))}
                  </span>
                  {evs.slice(0, 2).map((e) => (
                    <span key={e.id} title={`${timeLabel(e)} ${e.title}`} className="truncate rounded bg-accent/10 px-1 text-[11px] leading-[1.35rem] text-ink max-md:hidden">
                      {e.title}
                    </span>
                  ))}
                  {evs.length > 0 && (
                    <span className="hidden text-[11px] text-ink-3 max-md:block">일정 {evs.length}</span>
                  )}
                  {evs.length > 2 && <span className="text-[11px] text-ink-3 max-md:hidden">+{evs.length - 2}</span>}
                  {js.length > 0 && (
                    <span className="mt-auto flex items-center gap-0.5 pt-0.5" aria-hidden>
                      {js.slice(0, 5).map((j) => (
                        <span key={j.id} className="size-1.5 rounded-full" style={{ background: ws.model.colorOf(j.createdBy.uid) }} />
                      ))}
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        </div>
        <p className="mt-2 text-xs text-ink-3">점 하나가 일지 한 편이에요. 색은 쓴 사람이에요.</p>
      </section>

      <DayPanel key={day} day={day} events={eventsOn.get(day) ?? []} journals={journalsOn.get(day) ?? []} />
    </div>
  )
}

function DayPanel({ day, events, journals }: { day: string; events: CalEvent[]; journals: Journal[] }) {
  const ws = useWs()
  const [editing, setEditing] = useState<CalEvent | 'new' | null>(null)
  const mine = journals.find((j) => j.createdBy.uid === ws.user.uid)

  return (
    <section aria-label={`${dayTitle(day)} 자세히`} className="rounded-lg border border-line bg-raised p-4 xl:sticky xl:top-0 xl:self-start">
      <p className="text-base font-semibold text-ink">
        {Number(day.slice(5, 7))}월 {Number(day.slice(8))}일 ({weekday(day)})
      </p>

      <div className="mt-3 flex items-center justify-between">
        <p className="text-xs font-semibold text-ink-3">일정</p>
        {editing === null && (
          <Button size="sm" variant="ghost" onClick={() => setEditing('new')}>
            <Plus /> 일정 더하기
          </Button>
        )}
      </div>
      {editing !== null && <EventForm day={day} event={editing === 'new' ? null : editing} onDone={() => setEditing(null)} />}
      {events.length === 0 && editing === null && <p className="py-1 text-sm text-ink-3">이날은 일정이 없어요.</p>}
      <ul className="mt-1 space-y-2">
        {events.map((e) =>
          editing !== 'new' && editing?.id === e.id ? null : (
            <li key={e.id} className="rounded-md border border-line p-2.5">
              <p className="font-medium text-ink">{e.title}</p>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[13px] text-ink-2">
                <span className="flex items-center gap-1">
                  <Clock className="size-3.5 text-ink-3" strokeWidth={1.75} aria-hidden />
                  {timeLabel(e)}
                </span>
                {e.place && (
                  <span className="flex items-center gap-1">
                    <MapPin className="size-3.5 text-ink-3" strokeWidth={1.75} aria-hidden />
                    {e.place}
                  </span>
                )}
              </p>
              {e.memo && (
                // 메모의 [[훈련]] 링크: 그날 할 훈련 노트로 간다. 그래프에는 넣지 않는다 (노트 오른쪽 '링크된 언급'에만)
                <div className="prose-note prose-compact mt-1 text-ink-2">
                  <Markdown text={e.memo} exists={(x) => ws.model.byId.has(x)} onLink={(t) => ws.openTitle(t)} />
                </div>
              )}
              <EventLinks id={e.id} date={e.date} />
              <div className="mt-1.5 flex items-center gap-1 text-xs text-ink-3">
                <span className="size-1.5 rounded-full" style={{ background: ws.model.colorOf(e.createdBy.uid) }} />
                {e.createdBy.uid === ws.user.uid ? '내가' : `${e.createdBy.name}님이`} 올렸어요
                {e.createdBy.uid === ws.user.uid && (
                  <span className="ml-auto flex gap-0.5">
                    <Button size="icon" variant="ghost" className="size-7" aria-label="일정 고치기" onClick={() => setEditing(e)}>
                      <Pencil />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-7"
                      aria-label="일정 지우기"
                      onClick={() => void ws.remove(() => ws.store.removeEvent(ws.user, e.id), '일정을 지웠어요')}
                    >
                      <Trash2 />
                    </Button>
                  </span>
                )}
              </div>
            </li>
          ),
        )}
      </ul>

      <div className="mt-5 flex items-center justify-between border-t border-line pt-3">
        <p className="text-xs font-semibold text-ink-3">훈련 일지</p>
        <Button size="sm" variant={mine ? 'ghost' : 'outline'} onClick={() => ws.open({ kind: 'journal', date: day, uid: ws.user.uid })}>
          <NotebookPen /> {mine ? '내 일지 열기' : '내 일지 쓰기'}
        </Button>
      </div>
      {journals.length === 0 ? (
        <p className="py-1 text-sm text-ink-3">아직 이날 일지가 없어요.</p>
      ) : (
        <ul className="mt-1 space-y-1">
          {journals.map((j) => (
            <li key={j.id}>
              <JournalRow j={j} />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function JournalRow({ j, showDate = false }: { j: Journal; showDate?: boolean }) {
  const ws = useWs()
  const first = displayThought(j.body.replace(/^#+\s*/gm, '').replace(/^[-*]\s+/gm, '')).split('\n').find((l) => l.trim()) ?? ''
  return (
    <button
      type="button"
      onClick={() => ws.open({ kind: 'journal', date: j.date, uid: j.createdBy.uid })}
      className="flex w-full items-start gap-2.5 rounded-md px-2 py-1.5 text-left hover:bg-hover"
    >
      <span className="mt-1.5 size-2 shrink-0 rounded-full" style={{ background: ws.model.colorOf(j.createdBy.uid) }} />
      <span className="min-w-0 flex-1">
        <span className="block text-sm text-ink">
          {showDate && <span className="mr-1.5 text-ink-3">{dayTitle(j.date)}</span>}
          {j.createdBy.uid === ws.user.uid ? '내 일지' : `${j.createdBy.name}님 일지`}
        </span>
        <span className="block truncate text-[13px] text-ink-2">{first}</span>
      </span>
    </button>
  )
}

function EventForm({ day, event, onDone }: { day: string; event: CalEvent | null; onDone: () => void }) {
  const ws = useWs()
  const [v, setV] = useState<EventInput>(
    event
      ? { date: event.date, start: event.start, end: event.end, title: event.title, place: event.place, memo: event.memo }
      : { date: day, start: '19:00', end: '21:00', title: '', place: '', memo: '' },
  )
  const allDay = v.start === null
  // 새 일정만: 고른 요일마다 끝나는 날까지 같은 일정을 한 번에 올린다
  const [repeat, setRepeat] = useState(false)
  const [days, setDays] = useState<number[]>(() => [fromKey(day).getDay()])
  const [until, setUntil] = useState(() => addDays(day, 27))
  const dates = repeat && !event ? repeatDates(v.date, until, days) : [v.date]
  const save = async () => {
    const ok = await ws.run(
      async () => {
        if (event) return ws.store.updateEvent(ws.user, event.id, v)
        for (const date of dates) await ws.store.addEvent(ws.user, { ...v, date })
      },
      event ? '일정을 고쳤어요' : dates.length > 1 ? `일정 ${dates.length}개를 올렸어요` : '일정을 올렸어요',
    )
    if (ok && !event) {
      const when = (d: string) => `${Number(d.slice(5, 7))}월 ${Number(d.slice(8))}일`
      void ws.store.notify(ws.user, {
        kind: 'calendar',
        title: `새 일정: ${v.title}`,
        body: dates.length > 1 ? `${when(dates[0])}부터 ${dates.length}번 · ${ws.user.name}님이 올렸어요` : `${when(dates[0])} ${v.start ?? '하루 종일'}${v.place ? ` · ${v.place}` : ''} · ${ws.user.name}님이 올렸어요`,
      })
    }
    if (ok) onDone()
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
      className="mt-1 space-y-2 rounded-md border border-line bg-surface p-2.5"
    >
      <Input autoFocus value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} placeholder="일정 이름 (예: 스터디 4회)" aria-label="일정 이름" maxLength={60} />
      <div className="flex flex-wrap items-center gap-2">
        <Input type="date" value={v.date} onChange={(e) => setV({ ...v, date: e.target.value })} aria-label="날짜" className="w-auto" />
        <label className="flex items-center gap-1.5 text-sm text-ink-2">
          <input
            type="checkbox"
            checked={allDay}
            onChange={(e) => setV({ ...v, start: e.target.checked ? null : '19:00', end: e.target.checked ? null : '21:00' })}
            className="size-4 accent-[var(--accent)]"
          />
          하루 종일
        </label>
      </div>
      {!allDay && (
        <div className="flex items-center gap-1.5">
          <Input type="time" value={v.start ?? ''} onChange={(e) => setV({ ...v, start: e.target.value || null })} aria-label="시작 시간" className="w-auto" />
          <span className="text-ink-3">–</span>
          <Input type="time" value={v.end ?? ''} onChange={(e) => setV({ ...v, end: e.target.value || null })} aria-label="끝 시간" className="w-auto" />
        </div>
      )}
      {!event && (
        <div className="space-y-1.5">
          <label className="flex items-center gap-1.5 text-sm text-ink-2">
            <input type="checkbox" checked={repeat} onChange={(e) => {
                setRepeat(e.target.checked)
                if (e.target.checked && v.date) setDays([fromKey(v.date).getDay()])
              }} className="size-4 accent-[var(--accent)]" />
            매주 반복
          </label>
          {repeat && (
            <>
              <div className="flex flex-wrap gap-1" role="group" aria-label="반복 요일">
                {REPEAT_DAYS.map(([n, label]) => (
                  <FilterChip key={n} active={days.includes(n)} onClick={() => setDays(days.includes(n) ? days.filter((d) => d !== n) : [...days, n])}>
                    {label}
                  </FilterChip>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-sm text-ink-2">
                <Input type="date" value={until} min={v.date} onChange={(e) => setUntil(e.target.value)} aria-label="반복 끝나는 날" className="w-auto" />
                까지 · {dates.length}개{dates.length >= REPEAT_MAX && ` (한 번에 ${REPEAT_MAX}개까지)`}
              </div>
            </>
          )}
        </div>
      )}
      <Input value={v.place} onChange={(e) => setV({ ...v, place: e.target.value })} placeholder="장소 (선택)" aria-label="장소" maxLength={60} />
      <LinkEditor
        compact
        autoFocus={false}
        value={v.memo}
        onChange={(memo) => setV((old) => ({ ...old, memo }))}
        onSave={() => void save()}
        onCancel={onDone}
        maxLength={500}
        label="메모"
        placeholder="메모 (선택): 그날 할 훈련은 [[ 로 링크해요. 읽어 올 것, 준비물"
      />
      <div className="flex gap-1.5">
        <Button size="sm" type="submit" disabled={!v.title.trim() || dates.length === 0}>
          {event ? '고치기' : dates.length > 1 ? `${dates.length}개 올리기` : '올리기'}
        </Button>
        <Button size="sm" variant="ghost" onClick={onDone}>
          그만두기
        </Button>
      </div>
    </form>
  )
}

const REPEAT_MAX = 100
const REPEAT_DAYS: [number, string][] = [[1, '월'], [2, '화'], [3, '수'], [4, '목'], [5, '금'], [6, '토'], [0, '일']]

/** from부터 until까지 고른 요일에 해당하는 날짜들 (최대 REPEAT_MAX개) */
function repeatDates(from: string, until: string, days: number[]): string[] {
  const out: string[] = []
  if (!from || !until) return out
  for (let d = from; d <= until && out.length < REPEAT_MAX; d = addDays(d, 1)) {
    if (days.includes(fromKey(d).getDay())) out.push(d)
  }
  return out
}

/** 일지 모아보기: 사람별로 거르고, 날짜 최신순 */
function Archive() {
  const ws = useWs()
  const [who, setWho] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const authors = useMemo(() => {
    const seen = new Map<string, string>()
    for (const j of ws.model.journals) seen.set(j.createdBy.uid, j.createdBy.name)
    return [...seen.entries()]
  }, [ws.model.journals])
  const list = ws.model.journals.filter((j) => (!who || j.createdBy.uid === who) && (!query.trim() || j.body.toLowerCase().includes(query.trim().toLowerCase())))
  const byMonth = new Map<string, Journal[]>()
  for (const j of list) byMonth.set(j.date.slice(0, 7), [...(byMonth.get(j.date.slice(0, 7)) ?? []), j])
  const today = todayKey()

  return (
    <div className="max-w-3xl">
      <div className="flex flex-wrap items-center gap-1.5">
        <FilterChip active={who === null} onClick={() => setWho(null)}>
          모두 {ws.model.journals.length}
        </FilterChip>
        {authors.map(([uid, name]) => (
          <FilterChip key={uid} active={who === uid} onClick={() => setWho(uid)} color={ws.model.colorOf(uid)}>
            {uid === ws.user.uid ? '나' : name}
          </FilterChip>
        ))}
        <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="일지 안에서 찾기" aria-label="일지 안에서 찾기" className="ml-auto h-8 w-48" />
      </div>
      {ws.loadAll && ws.model.since && (
        <p className="mt-2 text-xs text-ink-3">
          최근 일지만 불러왔어요 ({ws.model.since}부터).{' '}
          <button type="button" className="text-accent hover:underline" onClick={ws.loadAll}>
            전부 불러오기
          </button>
        </p>
      )}
      {list.length === 0 ? (
        <div className="mt-6 text-sm text-ink-2">
          <p>{ws.model.journals.length === 0 ? '아직 쓴 일지가 없어요.' : '조건에 맞는 일지가 없어요.'}</p>
          <Button size="sm" className="mt-3" onClick={() => ws.open({ kind: 'journal', date: today, uid: ws.user.uid })}>
            <NotebookPen /> 오늘 일지 쓰기
          </Button>
        </div>
      ) : (
        [...byMonth.entries()].map(([month, js]) => (
          <section key={month} className="mt-6">
            <h2 className="mb-1 text-sm font-semibold text-ink-3">
              {month.slice(0, 4)}년 {Number(month.slice(5))}월 · {js.length}편
            </h2>
            <ul className="divide-y divide-line rounded-lg border border-line bg-raised">
              {js.map((j) => (
                <li key={j.id}>
                  <JournalRow j={j} showDate />
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
      <p className="mt-6 text-xs text-ink-3">일지에 [[개념]]을 적으면 그 개념 노트의 ‘링크된 언급’에 이 일지가 쌓여요.</p>
    </div>
  )
}

/** 이 일정(훈련)에 이어진 피드백·이야기거리: 수와 링크만, 쓰는 곳은 각 칸 */
function EventLinks({ id, date }: { id: string; date: string }) {
  const ws = useWs()
  const feedback = ws.model.feedback.filter((f) => f.eventId === id)
  const posts = ws.model.posts.filter((p) => p.eventId === id)
  return (
    <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[13px]">
      {feedback.length > 0 && (
        <button type="button" onClick={() => ws.open({ kind: 'feedback', uid: null })} className="flex items-center gap-1 text-ink-2 hover:text-accent">
          <MessageSquareText className="size-3.5" strokeWidth={1.75} aria-hidden />
          이 훈련의 피드백 {feedback.length}개
        </button>
      )}
      {posts.length > 0 && (
        <button type="button" onClick={() => ws.open({ kind: 'board' })} className="flex items-center gap-1 text-ink-2 hover:text-accent">
          <LayoutDashboard className="size-3.5" strokeWidth={1.75} aria-hidden />
          이야기거리 {posts.length}개
        </button>
      )}
      <button type="button" onClick={() => ws.composeFeedback({ date, eventId: id })} className="flex items-center gap-1 text-ink-3 hover:text-ink">
        <MessageSquarePlus className="size-3.5" strokeWidth={1.75} aria-hidden />
        피드백 남기기
      </button>
    </p>
  )
}
