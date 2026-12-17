'use client'

import { ChevronLeft, ChevronRight, Clock, MapPin, MessageSquarePlus, MessageSquareText, Pencil, BookOpen } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { addDays, journalId, todayKey, weekday } from '@/lib/dates'
import { byTime, timeLabel } from '@/lib/events'
import { BODY_MAX, findWikiLinks } from '@/lib/keyword'
import type { CalEvent } from '@/lib/types'
import { formatWhen } from '@/lib/misc'
import { cn } from '@/lib/utils'
import { useWs } from './context'
import { LinkEditor } from './link-editor'
import { Markdown, toggleTaskLine } from './markdown'
import { saveStateText, useAutosave } from './autosave'

const BASE = ['## 오늘 한 훈련', '- ', '', '## 알아챈 것', '- ', '', '## 다음에 해 볼 것', '- '].join('\n')

/** 새 일지 틀: 그날 일정 메모의 [[훈련]]을 '오늘 한 훈련'에 미리 넣는다 (휴대폰에서 바로 쓰게) */
function templateFor(events: CalEvent[]): string {
  const titles = [...new Set(events.flatMap((e) => findWikiLinks(e.memo)))].slice(0, 8)
  if (!titles.length) return BASE
  return ['## 오늘 한 훈련', ...titles.map((t) => `- [[${t}]] `), '', '## 알아챈 것', '- ', '', '## 다음에 해 볼 것', '- '].join('\n')
}

/** 훈련 일지 탭: 하루에 한 사람당 한 편. 내 일지만 고칠 수 있다 */
export function JournalView({ date, uid }: { date: string; uid: string }) {
  const ws = useWs()
  const j = ws.model.journalById.get(journalId(date, uid))
  // 날짜나 사람이 바뀌면 편집 상태를 새로
  return <JournalBody key={`${date}__${uid}__${j ? 'y' : 'n'}`} date={date} uid={uid} />
}

function JournalBody({ date, uid }: { date: string; uid: string }) {
  const ws = useWs()
  const j = ws.model.journalById.get(journalId(date, uid))
  const mine = uid === ws.user.uid
  const [editing, setEditing] = useState(mine && !j)
  const events = ws.model.events.filter((e) => e.date === date).sort(byTime)
  const TEMPLATE = templateFor(events)
  const [draft, setDraft] = useState(j?.body ?? TEMPLATE)
  const sameDay = ws.model.journals.filter((x) => x.date === date)
  const author = j?.createdBy.name ?? ws.model.people.find((p) => p.uid === uid)?.name ?? ''
  const today = todayKey()
  const received = ws.model.feedback.filter((f) => f.date === date && f.to.uid === uid)

  const startEdit = () => {
    setDraft(j?.body ?? TEMPLATE)
    setEditing(true)
  }
  // 쓰는 대로 저장한다. 다 지운 글은 저절로 지우지 않고, '저장하고 읽기'를 눌렀을 때만 일지를 지운다
  const auto = useAutosave({
    value: draft,
    saved: j?.body ?? TEMPLATE,
    active: editing && mine,
    save: (v) => {
      const body = v.trim() === TEMPLATE.trim() ? '' : v
      if (!body.trim()) return Promise.resolve(true)
      return ws.run(() => ws.store.saveJournal(ws.user, date, body))
    },
  })
  const save = async () => {
    const body = draft.trim() === TEMPLATE.trim() ? '' : draft
    if (!body.trim()) {
      const ok = !j || (await ws.run(() => ws.store.saveJournal(ws.user, date, ''), '일지를 지웠어요'))
      if (ok) setEditing(false)
      return
    }
    if (await auto.flush()) setEditing(false)
  }

  return (
    <article className="thin-scroll h-full overflow-y-auto">
      <div className="reading px-6 pb-24 pt-6 md:px-12">
        <div className="flex items-center gap-1 text-[13px] text-ink-3">
          <span className="mr-1">훈련 일지</span>
          <Button size="icon" variant="ghost" className="size-7" aria-label="전날" onClick={() => ws.open({ kind: 'journal', date: addDays(date, -1), uid })}>
            <ChevronLeft />
          </Button>
          <Button size="icon" variant="ghost" className="size-7" aria-label="다음 날" onClick={() => ws.open({ kind: 'journal', date: addDays(date, 1), uid })}>
            <ChevronRight />
          </Button>
          {date !== today && (
            <Button size="sm" variant="ghost" onClick={() => ws.open({ kind: 'journal', date: today, uid })}>
              오늘
            </Button>
          )}
          <span className="flex-1" />
          {mine && j && (
            editing ? (
              <Button size="sm" variant="ghost" onClick={() => void save()}>
                <BookOpen /> 읽기
              </Button>
            ) : (
              <Button size="sm" variant="ghost" onClick={() => startEdit()}>
                <Pencil /> 고치기
              </Button>
            )
          )}
        </div>

        <h1 className="mt-3 text-[28px] font-bold leading-tight text-ink">
          {Number(date.slice(5, 7))}월 {Number(date.slice(8))}일 ({weekday(date)})
        </h1>
        <p className="mt-1 flex items-center gap-1.5 text-sm text-ink-2">
          <span className="size-2 rounded-full" style={{ background: ws.model.colorOf(uid) }} />
          <button type="button" onClick={() => ws.open({ kind: 'actor', uid })} className="hover:text-ink hover:underline">
            {mine ? '내 일지' : `${author}님 일지`}
          </button>
          {j && <span className="text-ink-3">· {formatWhen(j.updatedAt)}에 저장</span>}
        </p>

        {/* 같은 날 다른 사람 일지 */}
        {(sameDay.length > 1 || (sameDay.length === 1 && sameDay[0].createdBy.uid !== uid) || !mine) && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {[...new Map([...sameDay.map((x) => [x.createdBy.uid, x.createdBy.name] as const), [ws.user.uid, '나'] as const]).entries()].map(([u, name]) => (
              <button
                key={u}
                type="button"
                aria-pressed={u === uid}
                onClick={() => ws.open({ kind: 'journal', date, uid: u })}
                className={cn(
                  'flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[13px]',
                  u === uid ? 'border-accent bg-accent-soft font-semibold text-accent' : 'border-line bg-raised text-ink-2 hover:text-ink',
                )}
              >
                <span className="size-1.5 rounded-full" style={{ background: ws.model.colorOf(u) }} />
                {u === ws.user.uid ? '나' : name}
              </button>
            ))}
          </div>
        )}

        {/* 이날 받은 피드백은 링크로만: 읽고 쓰는 곳은 피드백 보관함 */}
        <div className="mt-4 flex flex-wrap items-center gap-2 text-[13px]">
          {received.length > 0 && (
            <button
              type="button"
              onClick={() => ws.open({ kind: 'feedback', uid })}
              className="flex items-center gap-1 rounded-md border border-line bg-raised px-2.5 py-1 text-ink-2 hover:border-accent hover:text-accent"
            >
              <MessageSquareText className="size-3.5" strokeWidth={1.75} aria-hidden />
              이날 받은 피드백 {received.length}개
            </button>
          )}
          {!mine && (
            <button
              type="button"
              onClick={() => ws.composeFeedback({ date, to: { uid, name: author }, eventId: events[0]?.id ?? null })}
              className="flex items-center gap-1 rounded-md px-2 py-1 text-ink-2 hover:bg-hover hover:text-ink"
            >
              <MessageSquarePlus className="size-3.5" strokeWidth={1.75} aria-hidden />
              {author}님에게 피드백 남기기
            </button>
          )}
        </div>

        {events.length > 0 && (
          <section aria-label="이날 일정" className="mt-5 rounded-lg border border-line bg-raised px-3.5 py-2.5">
            <p className="text-xs font-semibold text-ink-3">이날 일정</p>
            <ul className="mt-1 space-y-0.5 text-sm">
              {events.map((e) => (
                <li key={e.id} className="flex flex-wrap items-center gap-x-3">
                  <span className="font-medium text-ink">{e.title}</span>
                  <span className="flex items-center gap-1 text-[13px] text-ink-2">
                    <Clock className="size-3.5 text-ink-3" strokeWidth={1.75} aria-hidden />
                    {timeLabel(e)}
                  </span>
                  {e.place && (
                    <span className="flex items-center gap-1 text-[13px] text-ink-2">
                      <MapPin className="size-3.5 text-ink-3" strokeWidth={1.75} aria-hidden />
                      {e.place}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}

        <div className="mt-6">
          {editing ? (
            <>
              <LinkEditor
                value={draft}
                onChange={setDraft}
                onSave={() => void save()}
                onCancel={() => void save()}
                maxLength={BODY_MAX}
                label={`${date} 훈련 일지`}
                placeholder="오늘 훈련에서 한 것, 알아챈 것을 적어 보세요. [[개념]]을 적으면 그 노트와 이어져요."
              />
              <div className="sticky bottom-3 mt-3 flex items-center gap-2 rounded-lg border border-line bg-raised/95 p-2 shadow-sm backdrop-blur">
                <Button size="sm" onClick={() => void save()}>
                  저장하고 읽기
                </Button>
                <span role="status" className="text-xs text-ink-2">{saveStateText(auto.state, auto.dirty)}</span>
                <span className="ml-auto pr-1 text-xs text-ink-3 max-sm:hidden">[[ 링크 · / 메뉴 · 다 지우고 ‘저장하고 읽기’를 누르면 일지가 지워져요</span>
              </div>
            </>
          ) : j ? (
            <div onDoubleClick={() => mine && startEdit()}>
              <Markdown
                text={j.body}
                exists={(x) => ws.model.byId.has(x)}
                onLink={(t) => ws.openTitle(t)}
                onToggleTask={mine ? (line, checked) => void ws.run(() => ws.store.saveJournal(ws.user, j.date, toggleTaskLine(j.body, line, checked))) : undefined}
              />
            </div>
          ) : mine ? (
            <button type="button" onClick={() => startEdit()} className="w-full rounded-lg border border-dashed border-line-strong px-4 py-6 text-left text-sm text-ink-2 hover:bg-hover">
              이날 일지가 아직 없어요. 눌러서 써 보세요.
            </button>
          ) : (
            <p className="text-sm text-ink-2">{author || '이 사람'}님은 이날 일지를 쓰지 않았어요.</p>
          )}
        </div>
      </div>
    </article>
  )
}
