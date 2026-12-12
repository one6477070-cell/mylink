'use client'

import { CalendarDays, ChevronDown, FileText, LayoutDashboard, MessageSquareText, NotebookPen, StickyNote } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { Input } from '@/components/ui/input'
import { fragmentLabel, otherEnd } from '@/lib/graph'
import { cleanKeyword, displayThought, findWikiLinks, keywordKey, matchesQuery, unlinkedSnippet } from '@/lib/keyword'
import { RELATIONS, RELATION_ORDER, arrowFrom, relationFrom } from '@/lib/relations'
import type { Journal } from '@/lib/types'
import { cn } from '@/lib/utils'
import { outlineOf } from './markdown'
import { useWs, whoDid } from './context'
import { RelationSelect, choiceOf, endsOf, type RelationChoice } from './relation-select'

/** 오른쪽 사이드바: 지금 노트의 링크된 언급, 나가는 링크, 링크되지 않은 언급, 관계 */
export function RightSidebar({ noteId, journal }: { noteId: string | null; journal: Journal | null }) {
  const ws = useWs()
  const note = noteId ? ws.model.byId.get(noteId) : undefined

  if (journal) {
    return (
      <Aside>
        <Header title={`${journal.date} 일지`} />
        <OutLinks body={journal.body} />
      </Aside>
    )
  }
  if (!note) {
    return (
      <Aside>
        <p className="px-4 py-4 text-sm leading-relaxed text-ink-3">노트를 고르면 여기에 링크된 언급, 나가는 링크, 관계가 보여요.</p>
      </Aside>
    )
  }
  return (
    <Aside>
      <Header title={fragmentLabel(note, 28)} />
      {note.kind === 'keyword' && <Outline body={note.body} />}
      <Backlinks id={note.id} title={note.kind === 'keyword' ? note.text : null} />
      {note.kind === 'keyword' && <OutLinks body={note.body} />}
      {note.kind === 'keyword' && <Unlinked id={note.id} title={note.text} />}
      <Relations id={note.id} />
    </Aside>
  )
}

/**
 * 목차: 본문 제목이 둘 이상일 때만. 누르면 그 제목으로 내려간다
 * (옵시디언 Outline, Heptabase의 Table of contents)
 */
function Outline({ body }: { body: string }) {
  const items = outlineOf(body)
  if (items.length < 2) return null
  const top = Math.min(...items.map((h) => h.level))
  return (
    <Section title="목차" count={items.length}>
      <ul>
        {items.map((h) => (
          <li key={h.n}>
            <button
              type="button"
              onClick={() => document.querySelector(`[data-note-body] [data-h="${h.n}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
              className="block w-full truncate rounded-md py-1 pr-3 text-left text-[13px] text-ink-2 hover:bg-hover hover:text-ink"
              style={{ paddingLeft: `${0.75 + (h.level - top) * 0.85}rem` }}
            >
              {h.text}
            </button>
          </li>
        ))}
      </ul>
    </Section>
  )
}

function Aside({ children }: { children: ReactNode }) {
  return <div className="thin-scroll h-full overflow-y-auto pb-6">{children}</div>
}

function Header({ title }: { title: string }) {
  return <p className="truncate px-4 pb-1 pt-3 text-xs font-semibold text-ink-3">{title}</p>
}

/** 접고 펴는 칸 (옵시디언 사이드바처럼 이름 + 개수) */
function Section({ title, count, children, defaultOpen = true }: { title: string; count: number; children: ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <section className="border-b border-line/70 px-2 py-1.5">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center gap-1 rounded-md px-2 py-1.5 text-left text-[13px] font-semibold text-ink hover:bg-hover"
      >
        <ChevronDown className={cn('size-3.5 text-ink-3 transition-transform', !open && '-rotate-90')} strokeWidth={2} aria-hidden />
        <span className="flex-1">{title}</span>
        <span className="text-xs font-normal text-ink-3">{count}</span>
      </button>
      {open && <div className="pb-1">{children}</div>}
    </section>
  )
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="px-3 py-1 text-[13px] text-ink-3">{children}</p>
}

/** 글에서 [[제목]]이 든 줄 하나 */
function lineWith(body: string, title: string): string {
  const key = keywordKey(title)
  const line = body.split('\n').find((l) => findWikiLinks(l).some((t) => keywordKey(t) === key))
  return displayThought((line ?? body.split('\n')[0] ?? '').replace(/^[#>\-*\s]+/, '')).slice(0, 90)
}

function Backlinks({ id, title }: { id: string; title: string | null }) {
  const ws = useWs()
  const list = ws.model.backlinks.get(id) ?? []
  return (
    <Section title="링크된 언급" count={list.length}>
      {list.length === 0 && <Empty>아직 이 노트를 부른 곳이 없어요.</Empty>}
      <ul>
        {list.map((b) => {
          if (b.kind === 'journal') {
            const j = ws.model.journalById.get(b.id)
            if (!j) return null
            return (
              <Row
                key={`j${b.id}`}
                icon={NotebookPen}
                title={`${j.date} · ${j.createdBy.uid === ws.user.uid ? '내' : j.createdBy.name} 일지`}
                snippet={title ? lineWith(j.body, title) : undefined}
                onClick={() => ws.open({ kind: 'journal', date: j.date, uid: j.createdBy.uid })}
              />
            )
          }
          if (b.kind === 'event') {
            const e = ws.model.events.find((x) => x.id === b.id)
            if (!e) return null
            return (
              <Row
                key={`e${b.id}`}
                icon={CalendarDays}
                title={`${e.date.slice(5).replace('-', '.')} 일정 · ${e.title}`}
                snippet={title ? lineWith(`${e.title}\n${e.memo}`, title) : undefined}
                onClick={() => ws.open({ kind: 'calendar', date: e.date })}
              />
            )
          }
          if (b.kind === 'post') {
            const p = ws.model.postById.get(b.id)
            if (!p) return null
            return (
              <Row
                key={`p${b.id}`}
                icon={LayoutDashboard}
                title={`이야기거리 · ${p.title}`}
                snippet={title ? lineWith(p.body, title) : undefined}
                onClick={() => ws.open({ kind: 'board' })}
              />
            )
          }
          if (b.kind === 'feedback') {
            const x = ws.model.feedbackById.get(b.id)
            if (!x) return null
            return (
              <Row
                key={`f${b.id}`}
                icon={MessageSquareText}
                title={`피드백 · ${x.date} ${x.to.uid === ws.user.uid ? '나' : x.to.name}에게`}
                snippet={title ? lineWith(x.body, title) : undefined}
                onClick={() => ws.open({ kind: 'feedback', uid: x.to.uid })}
              />
            )
          }
          const f = ws.model.byId.get(b.id)
          if (!f) return null
          return (
            <Row
              key={`n${b.id}`}
              icon={FileText}
              title={f.text}
              snippet={title ? lineWith(f.body, title) : undefined}
              onClick={() => ws.open({ kind: 'note', id: f.id })}
              preview={f.id}
            />
          )
        })}
      </ul>
    </Section>
  )
}

function OutLinks({ body }: { body: string }) {
  const ws = useWs()
  const targets = findWikiLinks(body)
  return (
    <Section title="나가는 링크" count={targets.length}>
      {targets.length === 0 && <Empty>본문에 [[링크]]가 없어요.</Empty>}
      <ul>
        {targets.map((t) => {
          const exists = ws.model.byId.has(ws.model.idOf(t))
          return (
            <Row
              key={t}
              icon={FileText}
              title={t}
              dashed={!exists}
              snippet={exists ? undefined : '아직 없는 노트예요. 누르면 만들어요'}
              onClick={() => ws.openTitle(t)}
              preview={exists ? ws.model.idOf(t) : undefined}
            />
          )
        })}
      </ul>
    </Section>
  )
}

/** 링크되지 않은 언급: 다른 노트 본문에 이 제목이 [[ ]] 없이 나온 곳. 노트면 한 번에 링크로 바꾼다 */
function Unlinked({ id, title }: { id: string; title: string }) {
  const ws = useWs()
  const found = useMemo(() => {
    const out: { kind: 'note' | 'journal'; id: string; label: string; snippet: string }[] = []
    for (const f of ws.model.fragments) {
      if (f.id === id || f.kind !== 'keyword' || !f.body) continue
      const s = unlinkedSnippet(f.body, title)
      if (s) out.push({ kind: 'note', id: f.id, label: f.text, snippet: s })
    }
    for (const j of ws.model.journals) {
      const s = unlinkedSnippet(j.body, title)
      if (s) out.push({ kind: 'journal', id: j.id, label: `${j.date} · ${j.createdBy.name} 일지`, snippet: s })
    }
    return out
  }, [ws.model, id, title])

  const linkIt = (fid: string) => {
    const f = ws.model.byId.get(fid)
    if (!f) return
    // [[ ]] 밖에서 처음 나온 곳 하나만 바꾼다
    const parts = f.body.split(/(\[\[[^[\]\n]+\]\])/)
    let done = false
    const next = parts
      .map((p) => {
        if (done || p.startsWith('[[')) return p
        const at = p.indexOf(title)
        if (at < 0) return p
        done = true
        return `${p.slice(0, at)}[[${title}]]${p.slice(at + title.length)}`
      })
      .join('')
    void ws.run(() => ws.store.updateBody(ws.user, fid, next), `‘${f.text}’ 본문에 링크를 걸었어요`)
  }

  return (
    <Section title="링크되지 않은 언급" count={found.length} defaultOpen={found.length > 0}>
      {found.length === 0 && <Empty>이름만 나온 곳이 없어요.</Empty>}
      <ul>
        {found.map((u) => (
          <li key={u.kind + u.id} className="group rounded-md px-3 py-1.5 hover:bg-hover">
            <button
              type="button"
              className="block w-full text-left"
              onClick={() => {
                if (u.kind === 'note') ws.open({ kind: 'note', id: u.id })
                else {
                  const j = ws.model.journalById.get(u.id)
                  if (j) ws.open({ kind: 'journal', date: j.date, uid: j.createdBy.uid })
                }
              }}
            >
              <span className="block truncate text-[13px] font-medium text-ink">{u.label}</span>
              <span className="block text-xs leading-relaxed text-ink-2">{u.snippet}</span>
            </button>
            {u.kind === 'note' && (
              <button type="button" onClick={() => linkIt(u.id)} className="mt-1 text-xs font-medium text-accent hover:underline">
                링크로 바꾸기
              </button>
            )}
          </li>
        ))}
      </ul>
    </Section>
  )
}

function Relations({ id }: { id: string }) {
  const ws = useWs()
  const links = ws.model.linksOf.get(id) ?? []
  const [choice, setChoice] = useState<RelationChoice>({ rel: 'related', out: true })
  const [q, setQ] = useState('')

  const connect = (other: string) => {
    const [from, to] = endsOf(choice, id, other)
    setQ('')
    void ws.run(() => ws.store.connect(ws.user, from, to, choice.rel), '이었어요')
  }
  const mineTo = new Set(links.filter((l) => l.createdBy.uid === ws.user.uid).map((l) => otherEnd(l, id)))
  const query = q.trim()
  const results = query
    ? ws.model.fragments
        .filter((f) => f.id !== id && !mineTo.has(f.id) && matchesQuery(f.kind === 'thought' ? displayThought(f.text) : f.text, query))
        .slice(0, 6)
    : []
  const canCreate = Boolean(keywordKey(query) && !ws.model.byId.has(ws.model.idOf(query)))

  // 관계 종류별로 묶어서
  const groups = RELATION_ORDER.map((rel) => ({ rel, items: links.filter((l) => l.rel === rel) })).filter((g) => g.items.length)

  return (
    <Section title="관계" count={links.length}>
      {links.length === 0 && <Empty>아직 이은 관계가 없어요.</Empty>}
      {groups.map((g) => (
        <div key={g.rel} className="mt-1">
          <p className="px-3 pb-0.5 pt-1 text-[11px] font-semibold uppercase tracking-wide text-ink-3">{RELATIONS[g.rel].label}</p>
          <ul>
            {g.items.map((l) => {
              const other = ws.model.byId.get(otherEnd(l, id))
              if (!other) return null
              const mine = l.createdBy.uid === ws.user.uid
              return (
                <li key={l.id} className="rounded-md px-3 py-1.5 hover:bg-hover">
                  <div className="flex items-start gap-2">
                    <span className="mt-[7px] h-[3px] w-3 shrink-0 rounded-full" style={{ background: ws.model.colorOf(l.createdBy.uid) }} aria-hidden />
                    <div className="min-w-0 flex-1">
                      <button type="button" data-preview={other.id} onClick={() => ws.open({ kind: 'note', id: other.id })} className="block max-w-full truncate text-left text-[13px] font-medium text-ink hover:text-accent">
                        {arrowFrom(l, id) !== '—' && <span className="mr-1 text-ink-3">{arrowFrom(l, id)}</span>}
                        {fragmentLabel(other, 40)}
                      </button>
                      <p className="text-xs text-ink-3">
                        {relationFrom(l, id)} · {whoDid(l.createdBy, ws.user)} 이음
                      </p>
                      {mine && (
                        <div className="mt-1 flex items-center gap-1.5">
                          <RelationSelect compact value={choiceOf(l, id)} label={`${fragmentLabel(other, 20)}와의 관계 바꾸기`} onChange={(c) => {
                            const [from, to] = endsOf(c, id, other.id)
                            void ws.run(() => ws.store.connect(ws.user, from, to, c.rel), '관계를 바꿨어요')
                          }} />
                          <button type="button" onClick={() => void ws.run(() => ws.store.disconnect(ws.user, l.id), '끊었어요')} className="shrink-0 rounded px-1.5 py-0.5 text-xs text-ink-3 hover:bg-hover hover:text-danger">
                            끊기
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
        </div>
      ))}

      <div className="mx-2 mt-3 space-y-1.5 rounded-lg border border-line bg-raised p-2">
        <p className="px-1 text-xs font-semibold text-ink-2">잇기</p>
        <RelationSelect compact value={choice} onChange={setChoice} label="이을 관계" className="w-full" />
        <Input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="이을 노트 찾기"
          aria-label="이을 노트 찾기"
          className="h-8"
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || e.nativeEvent.isComposing || e.keyCode === 229) return
            e.preventDefault()
            if (results[0]) connect(results[0].id)
          }}
        />
        {query && (
          <ul>
            {results.map((f) => (
              <li key={f.id}>
                <button type="button" onClick={() => connect(f.id)} className="flex w-full items-center gap-2 rounded-md px-2 py-1 text-left text-[13px] text-ink hover:bg-hover">
                  {f.kind === 'thought' ? <StickyNote className="size-3.5 text-ink-3" strokeWidth={1.75} /> : <FileText className="size-3.5 text-ink-3" strokeWidth={1.75} />}
                  <span className="truncate">{fragmentLabel(f, 40)}</span>
                </button>
              </li>
            ))}
            {canCreate && (
              <li>
                <button
                  type="button"
                  onClick={() => {
                    const label = cleanKeyword(query)
                    setQ('')
                    void ws.run(async () => {
                      const other = await ws.store.addKeyword(ws.user, label, { asThrower: true })
                      const [from, to] = endsOf(choice, id, other)
                      await ws.store.connect(ws.user, from, to, choice.rel)
                    }, '새 개념을 만들고 이었어요')
                  }}
                  className="w-full rounded-md px-2 py-1 text-left text-[13px] text-accent hover:bg-hover"
                >
                  ‘{cleanKeyword(query)}’ 새 개념으로 만들고 잇기
                </button>
              </li>
            )}
            {results.length === 0 && !canCreate && <li className="px-2 py-1 text-xs text-ink-3">맞는 노트가 없어요</li>}
          </ul>
        )}
      </div>
    </Section>
  )
}

function Row({
  icon: Icon,
  title,
  snippet,
  dashed = false,
  onClick,
  preview,
}: {
  icon: typeof FileText
  title: string
  snippet?: string
  dashed?: boolean
  onClick: () => void
  /** 마우스를 올리면 미리 볼 노트 id */
  preview?: string
}) {
  return (
    <li>
      <button type="button" onClick={onClick} data-preview={preview} className="flex w-full items-start gap-2 rounded-md px-3 py-1.5 text-left hover:bg-hover">
        <Icon className="mt-0.5 size-3.5 shrink-0 text-ink-3" strokeWidth={1.75} aria-hidden />
        <span className="min-w-0">
          <span className={cn('block truncate text-[13px] font-medium', dashed ? 'text-ink-2 underline decoration-dashed underline-offset-2' : 'text-ink')}>{title}</span>
          {snippet && <span className="block text-xs leading-relaxed text-ink-2">{snippet}</span>}
        </span>
      </button>
    </li>
  )
}
