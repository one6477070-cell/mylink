'use client'

import { BookOpen, Pencil } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { POST_KINDS } from '@/lib/entries'
import { BODY_MAX, displayThought } from '@/lib/keyword'
import { formatWhen } from '@/lib/misc'
import { cn } from '@/lib/utils'
import { ViewHeader, currentPeople, shortDay } from './bits'
import { useWs } from './context'
import { LinkEditor } from './link-editor'
import { Markdown, toggleTaskLine } from './markdown'
import { saveStateText, useAutosave } from './autosave'

const SHOW = 5

const firstLine = (body: string) =>
  displayThought(body.replace(/^#+\s*/gm, '').replace(/^[-*>]\s+/gm, ''))
    .split('\n')
    .find((l) => l.trim()) ?? ''

/**
 * 배우 페이지: 한 사람당 한 장. 위는 본인이 자유롭게 쓰고(형식 없음),
 * 아래는 그 사람의 기록(받은 피드백, 훈련 일지, 올린 이야기거리, 던진 개념)이 저절로 모인다.
 */
export function ActorView({ uid }: { uid: string }) {
  const ws = useWs()
  const mine = uid === ws.user.uid
  const profile = ws.model.profileOf.get(uid)
  const person = ws.model.people.find((p) => p.uid === uid)
  const name = mine ? ws.user.name : (profile?.name ?? person?.name ?? '')
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  // 아직 아무것도 쓰지 않은 나도 이름 줄에 있게
  // 내보낸 사람은 이름 줄에서 뺀다 (currentPeople)
  const current = currentPeople(ws)
  const people = current.some((p) => p.uid === ws.user.uid)
    ? current
    : [{ ...ws.user, color: ws.model.colorOf(ws.user.uid), firstAt: 0 }, ...current]

  const received = ws.model.feedback.filter((f) => f.to.uid === uid)
  const journals = ws.model.journals.filter((j) => j.createdBy.uid === uid)
  const posts = ws.model.posts.filter((p) => p.createdBy.uid === uid)
  const concepts = ws.model.fragments.filter((f) => f.kind === 'keyword' && uid in f.throwers)

  const start = () => {
    setDraft(profile?.body ?? '')
    setEditing(true)
  }
  // 쓰는 대로 저장한다
  const auto = useAutosave({
    value: draft,
    saved: profile?.body ?? '',
    active: editing && mine,
    save: (v) => ws.run(() => ws.store.saveProfile(ws.user, v)),
  })
  const save = async () => {
    if (await auto.flush()) setEditing(false)
  }

  return (
    <div className="thin-scroll h-full overflow-y-auto">
      <div className="reading px-6 pb-24 pt-6 md:px-12">
        {/* 스터디원 사이를 바로 넘어가는 이름 줄 */}
        <nav aria-label="스터디원" className="flex flex-wrap gap-1.5">
          {people.map((p) => (
            <button
              key={p.uid}
              type="button"
              aria-pressed={p.uid === uid}
              onClick={() => ws.open({ kind: 'actor', uid: p.uid })}
              className={cn(
                'flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[13px]',
                p.uid === uid ? 'border-accent bg-accent-soft font-semibold text-accent' : 'border-line bg-raised text-ink-2 hover:text-ink',
              )}
            >
              <span className="size-1.5 rounded-full" style={{ background: p.color }} />
              {p.uid === ws.user.uid ? '나' : p.name}
            </button>
          ))}
        </nav>

        <div className="mt-5">
          <ViewHeader title={`${name}`} desc={mine ? '내 배우 페이지예요. 나를 자유롭게 적어 두세요.' : `${name}님의 배우 페이지예요.`}>
            {mine && !editing && profile?.body.trim() && (
              <Button variant="outline" onClick={start}>
                <Pencil /> 고치기
              </Button>
            )}
            {mine && editing && (
              <Button variant="ghost" onClick={() => void save()}>
                <BookOpen /> 읽기
              </Button>
            )}
          </ViewHeader>
        </div>

        <div className="mt-5">
          {editing ? (
            <>
              <LinkEditor
                value={draft}
                onChange={setDraft}
                onSave={() => void save()}
                onCancel={() => void save()}
                maxLength={BODY_MAX}
                label="내 배우 페이지"
                placeholder="형식 없이 자유롭게: 어떤 배우인지, 요즘 붙잡고 있는 것, 해 온 작업…"
              />
              <div className="sticky bottom-3 mt-3 flex items-center gap-2 rounded-lg border border-line bg-raised/95 p-2 shadow-sm backdrop-blur">
                <Button size="sm" onClick={() => void save()}>
                  저장하고 읽기
                </Button>
                <span role="status" className="text-xs text-ink-2">{saveStateText(auto.state, auto.dirty)}</span>
              </div>
            </>
          ) : profile?.body.trim() ? (
            <div onDoubleClick={() => mine && start()}>
              <Markdown
                text={profile.body}
                exists={(x) => ws.model.byId.has(x)}
                onLink={(t) => ws.openTitle(t)}
                onToggleTask={mine ? (line, checked) => void ws.run(() => ws.store.saveProfile(ws.user, toggleTaskLine(profile.body, line, checked))) : undefined}
              />
              <p className="mt-3 text-xs text-ink-3">{formatWhen(profile.updatedAt)}에 고쳤어요</p>
            </div>
          ) : mine ? (
            <button type="button" onClick={start} className="w-full rounded-lg border border-dashed border-line-strong px-4 py-6 text-left text-sm text-ink-2 hover:bg-hover">
              아직 비어 있어요. 눌러서 나를 적어 보세요.
            </button>
          ) : (
            <p className="text-sm text-ink-2">{name}님은 아직 배우 페이지를 쓰지 않았어요.</p>
          )}
        </div>

        {/* 저절로 모이는 기록 */}
        <div className="mt-10 space-y-7 border-t border-line pt-6">
          <Group title="받은 피드백" count={received.length} more={() => ws.open({ kind: 'feedback', uid })} empty="아직 받은 피드백이 없어요.">
            {received.slice(0, SHOW).map((f) => (
              <Row key={f.id} onClick={() => ws.open({ kind: 'feedback', uid })} meta={`${shortDay(f.date)} · ${f.createdBy.uid === ws.user.uid ? '나' : f.createdBy.name}`}>
                {firstLine(f.body)}
              </Row>
            ))}
          </Group>
          <Group title="훈련 일지" count={journals.length} more={journals.length > SHOW ? () => ws.open({ kind: 'calendar' }) : undefined} empty="아직 쓴 일지가 없어요.">
            {journals.slice(0, SHOW).map((j) => (
              <Row key={j.id} onClick={() => ws.open({ kind: 'journal', date: j.date, uid })} meta={shortDay(j.date)}>
                {firstLine(j.body)}
              </Row>
            ))}
          </Group>
          <Group title="올린 이야기거리" count={posts.length} more={() => ws.open({ kind: 'board' })} empty="아직 올린 이야기거리가 없어요.">
            {posts.slice(0, SHOW).map((p) => (
              <Row key={p.id} onClick={() => ws.open({ kind: 'board' })} meta={`${POST_KINDS[p.kind].label} · ${shortDay(p.date)}`}>
                {p.title}
              </Row>
            ))}
          </Group>
          <Group title="던진 개념" count={concepts.length} empty="아직 던진 개념이 없어요.">
            <li className="flex flex-wrap gap-1.5 pt-1">
              {concepts.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => ws.open({ kind: 'note', id: f.id })}
                  className="rounded-md border border-line bg-raised px-2 py-0.5 text-[13px] text-ink-2 hover:border-accent hover:text-accent"
                >
                  {f.text}
                </button>
              ))}
            </li>
          </Group>
        </div>
      </div>
    </div>
  )
}

function Group({ title, count, more, empty, children }: { title: string; count: number; more?: () => void; empty: string; children: ReactNode }) {
  return (
    <section aria-label={title}>
      <div className="flex items-center gap-2">
        <h2 className="text-sm font-semibold text-ink">{title}</h2>
        <span className="text-xs text-ink-3">{count}</span>
        {more && count > 0 && (
          <button type="button" onClick={more} className="ml-auto text-[13px] text-ink-2 hover:text-accent">
            모두 보기
          </button>
        )}
      </div>
      {count === 0 ? <p className="mt-1 text-[13px] text-ink-3">{empty}</p> : <ul className="mt-1">{children}</ul>}
    </section>
  )
}

function Row({ meta, onClick, children }: { meta: string; onClick: () => void; children: ReactNode }) {
  return (
    <li>
      <button type="button" onClick={onClick} className="flex w-full items-baseline gap-3 rounded-md px-2 py-1.5 text-left hover:bg-hover">
        <span className="w-28 shrink-0 text-xs text-ink-3">{meta}</span>
        <span className="min-w-0 flex-1 truncate text-sm text-ink">{children}</span>
      </button>
    </li>
  )
}
