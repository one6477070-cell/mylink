'use client'

import { CalendarDays, NotebookPen, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { journalId, todayKey } from '@/lib/dates'
import { BODY_MAX, displayThought } from '@/lib/keyword'
import type { Feedback, FeedbackInput, Person } from '@/lib/types'
import { EventSelect, FilterChip, PersonName, PersonSelect, ViewHeader, shortDay } from './bits'
import { isNew, useWs, type FeedbackPreset } from './context'
import { Replies } from './replies'
import { LinkEditor } from './link-editor'
import { Markdown } from './markdown'

type Mode = 'to-me' | 'by-me' | 'all' | 'person'

/**
 * 피드백 보관함: 훈련에서 주고받은 피드백을 일지와 따로 쌓는다.
 * 훈련과는 링크로만 잇는다 (그날 받은 사람 일지, 고른 일정, 본문의 [[개념]]).
 */
export function FeedbackView({ uid }: { uid: string | null }) {
  const ws = useWs()
  // 보관함은 받은 피드백을 읽고 댓글 다는 곳 (사용자 요청 2026-12-15): 사람을 정해 열지 않으면 늘 나에게 온 것부터
  const [mode, setMode] = useState<Mode>(uid && uid !== ws.user.uid ? 'person' : 'to-me')
  const [who, setWho] = useState<string>(uid && uid !== ws.user.uid ? uid : '')
  const [composing, setComposing] = useState<FeedbackPreset | null>(ws.feedbackPreset)
  const [editing, setEditing] = useState<string | null>(null)

  // 다른 곳에서 '피드백 남기기'로 들어오면 입력을 미리 채워 연다 (누를 때마다 새 값)
  const [seenPreset, setSeenPreset] = useState(ws.feedbackPreset)
  if (ws.feedbackPreset !== seenPreset) {
    setSeenPreset(ws.feedbackPreset)
    if (ws.feedbackPreset) setComposing(ws.feedbackPreset)
  }

  // 탭이 다른 사람으로 다시 열리면 거르기도 따라간다
  const [seenUid, setSeenUid] = useState(uid)
  if (uid !== seenUid) {
    setSeenUid(uid)
    if (uid) {
      setMode(uid === ws.user.uid ? 'to-me' : 'person')
      setWho(uid === ws.user.uid ? '' : uid)
    }
  }

  const list = ws.model.feedback.filter((f) => {
    if (mode === 'to-me') return f.to.uid === ws.user.uid
    if (mode === 'by-me') return f.createdBy.uid === ws.user.uid
    if (mode === 'person') return !who || f.to.uid === who
    return true
  })
  const days = [...new Set(list.map((f) => f.date))]
  const whoName = ws.model.people.find((p) => p.uid === who)?.name

  return (
    <div className="thin-scroll h-full overflow-y-auto">
      <div className="max-w-[52rem] px-6 pb-24 pt-6 md:px-10">
        <ViewHeader
          title="피드백 보관함"
          desc={
            ws.narrow
              ? '받은 피드백을 읽고 댓글을 달아요. 새 피드백은 오늘 화면의 오늘의 피드백에서 써요.'
              : '받은 피드백을 읽고 댓글을 달아요. 스터디원 모두 읽고, 쓴 사람만 고쳐요.'
          }
        >
          {/* 쓰기는 '오늘'이 맡는다. 컴퓨터에는 '오늘' 화면이 없어 작은 버튼으로 남긴다 */}
          {!composing && !ws.narrow && (
            <Button variant="outline" size="sm" onClick={() => setComposing({ date: todayKey() })}>
              <Plus /> 피드백 남기기
            </Button>
          )}
        </ViewHeader>

        {composing && (
          <FeedbackForm key={JSON.stringify(composing)} preset={composing} feedback={null} onDone={() => setComposing(null)} />
        )}

        <div className="mt-5 flex flex-wrap items-center gap-1.5">
          <FilterChip active={mode === 'to-me'} onClick={() => setMode('to-me')}>나에게 온</FilterChip>
          <FilterChip active={mode === 'by-me'} onClick={() => setMode('by-me')}>내가 준</FilterChip>
          <FilterChip active={mode === 'all'} onClick={() => setMode('all')}>전체</FilterChip>
          <span className="mx-1 h-5 w-px bg-line" />
          <PersonSelect
            label="받은 사람으로 거르기"
            placeholder="받은 사람 고르기"
            value={mode === 'person' ? who : ''}
            onChange={(p) => {
              setWho(p?.uid ?? '')
              setMode(p ? (p.uid === ws.user.uid ? 'to-me' : 'person') : 'all')
            }}
          />
        </div>

        <p className="mt-3 text-[13px] text-ink-3">
          {mode === 'to-me' && `나에게 온 피드백 ${list.length}개`}
          {mode === 'by-me' && `내가 준 피드백 ${list.length}개`}
          {mode === 'all' && `피드백 ${list.length}개`}
          {mode === 'person' && `${whoName ?? ''}님에게 온 피드백 ${list.length}개`}
        </p>

        {ws.loadAll && ws.model.since && (
          <p className="mt-1 text-xs text-ink-3">
            최근 기록만 불러왔어요 ({ws.model.since}부터).{' '}
            <button type="button" className="text-accent hover:underline" onClick={ws.loadAll}>
              전부 불러오기
            </button>
          </p>
        )}

        {list.length === 0 && (
          <p className="mt-6 rounded-lg border border-dashed border-line-strong px-4 py-6 text-sm text-ink-2">
            {mode === 'to-me' ? '아직 나에게 온 피드백이 없어요.' : '아직 피드백이 없어요.'}
          </p>
        )}

        <div className="mt-2 space-y-6">
          {days.map((day) => (
            <section key={day} aria-label={shortDay(day)}>
              <h2 className="sticky top-0 z-10 bg-surface/95 py-1.5 text-sm font-semibold text-ink-2 backdrop-blur">{shortDay(day)}</h2>
              <ul className="mt-1 space-y-2">
                {list
                  .filter((f) => f.date === day)
                  .map((f) =>
                    editing === f.id ? (
                      <li key={f.id}>
                        <FeedbackForm preset={null} feedback={f} onDone={() => setEditing(null)} />
                      </li>
                    ) : (
                      <li key={f.id}>
                        <FeedbackCard f={f} onEdit={() => setEditing(f.id)} />
                      </li>
                    ),
                  )}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </div>
  )
}

function FeedbackCard({ f, onEdit }: { f: Feedback; onEdit: () => void }) {
  const ws = useWs()
  const mine = f.createdBy.uid === ws.user.uid
  const ev = f.eventId ? ws.model.events.find((e) => e.id === f.eventId) : null
  const journal = ws.model.journalById.get(journalId(f.date, f.to.uid))
  return (
    <article className="rounded-lg border border-line bg-raised px-4 py-3">
      <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[13px] text-ink-2">
        <PersonName person={f.createdBy} />
        <span className="text-ink-3">→</span>
        <PersonName person={f.to} className="font-semibold text-ink" />
        {isNew(ws, 'feedback', f.createdBy, f.createdAt) && <span className="rounded bg-accent-soft px-1.5 text-[11px] font-semibold text-accent">새</span>}
        <span className="flex-1" />
        {mine && (
          <span className="flex gap-0.5">
            <Button size="icon" variant="ghost" className="size-7" aria-label="피드백 고치기" onClick={onEdit}>
              <Pencil />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              className="size-7"
              aria-label="피드백 지우기"
              onClick={() => void ws.remove(() => ws.store.removeFeedback(ws.user, f.id), '피드백을 지웠어요')}
            >
              <Trash2 />
            </Button>
          </span>
        )}
      </p>
      <div className="mt-2">
        <Markdown text={f.body} exists={(x) => ws.model.byId.has(x)} onLink={(t) => ws.openTitle(t)} />
      </div>
      {(ev || journal) && (
        <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 border-t border-line pt-2 text-[13px]">
          {ev && (
            <button type="button" onClick={() => ws.open({ kind: 'calendar' })} className="flex items-center gap-1 text-ink-2 hover:text-accent">
              <CalendarDays className="size-3.5" strokeWidth={1.75} aria-hidden />
              {ev.title}
            </button>
          )}
          {journal && (
            <button
              type="button"
              onClick={() => ws.open({ kind: 'journal', date: f.date, uid: f.to.uid })}
              className="flex items-center gap-1 text-ink-2 hover:text-accent"
            >
              <NotebookPen className="size-3.5" strokeWidth={1.75} aria-hidden />
              {f.to.uid === ws.user.uid ? '내' : `${f.to.name}님`} 그날 일지
            </button>
          )}
        </p>
      )}
      <Replies target="feedback" targetId={f.id} className="mt-2 border-t border-line pt-2" />
    </article>
  )
}

function FeedbackForm({ preset, feedback, onDone }: { preset: FeedbackPreset | null; feedback: Feedback | null; onDone: () => void }) {
  const ws = useWs()
  const [v, setV] = useState<{ date: string; to: Person | null; eventId: string | null; body: string }>(
    feedback
      ? { date: feedback.date, to: feedback.to, eventId: feedback.eventId, body: feedback.body }
      : { date: preset?.date ?? todayKey(), to: preset?.to ?? null, eventId: preset?.eventId ?? null, body: '' },
  )
  const ready = !!v.to && !!v.body.trim()
  const save = async () => {
    if (!v.to) {
      ws.say('피드백을 받은 사람을 골라 주세요.', 'error')
      return
    }
    const input: FeedbackInput = { date: v.date, to: v.to, eventId: v.eventId, body: v.body }
    const ok = await ws.run(
      () => (feedback ? ws.store.updateFeedback(ws.user, feedback.id, input) : ws.store.addFeedback(ws.user, input).then(() => undefined)),
      feedback ? '피드백을 고쳤어요' : '피드백을 남겼어요',
    )
    if (ok && !feedback) void ws.store.notify(ws.user, { kind: 'feedback', to: v.to.uid, title: `${ws.user.name}님이 피드백을 남겼어요`, body: displayThought(v.body).slice(0, 120) })
    if (ok) onDone()
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
      className="mt-4 space-y-2.5 rounded-lg border border-accent/40 bg-raised p-3.5"
      aria-label={feedback ? '피드백 고치기' : '피드백 남기기'}
    >
      <div className="flex flex-wrap items-center gap-2 text-sm text-ink-2">
        <PersonSelect label="받은 사람" placeholder="받은 사람" value={v.to?.uid ?? ''} onChange={(to) => setV({ ...v, to })} />
        <span>에게</span>
        <Input type="date" value={v.date} onChange={(e) => setV({ ...v, date: e.target.value, eventId: null })} aria-label="날짜" className="w-auto" />
        <EventSelect date={v.date} value={v.eventId} onChange={(eventId) => setV({ ...v, eventId })} />
      </div>
      <LinkEditor
        value={v.body}
        onChange={(body) => setV({ ...v, body })}
        onSave={() => void save()}
        onCancel={onDone}
        maxLength={BODY_MAX}
        compact
        label="피드백 내용"
        placeholder="본 것을 먼저, 해석은 나중에. [[개념]]을 적으면 그 노트와 이어져요."
      />
      <div className="flex items-center gap-1.5">
        <Button size="sm" type="submit" disabled={!ready}>
          {feedback ? '고치기' : '남기기'}
        </Button>
        <Button size="sm" variant="ghost" onClick={onDone}>
          그만두기
        </Button>
        <span className="ml-auto text-xs text-ink-3">[[ 로 개념 링크 · ⌘S 저장</span>
      </div>
    </form>
  )
}
