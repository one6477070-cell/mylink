'use client'

import { ArrowUpRight, CalendarDays, FileText, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { todayKey } from '@/lib/dates'
import { POST_KINDS, POST_KIND_LIST } from '@/lib/entries'
import { BODY_MAX, displayThought } from '@/lib/keyword'
import type { Post, PostInput, PostKind } from '@/lib/types'
import { cn } from '@/lib/utils'
import { EventSelect, FilterChip, PersonName, ViewHeader, shortDay } from './bits'
import { isNew, useWs } from './context'
import { Replies } from './replies'
import { LinkEditor } from './link-editor'
import { Markdown } from './markdown'

/**
 * 이야기거리 판 (발제·담론): 스터디 공통의 인박스.
 * 카드 한 장 = 같이 이야기할 거리 하나. 핵심 키워드를 크게 보여 판 전체가 한눈에 들어오게 한다.
 * 영구 노트(그래프·구조 보기)와 층위가 달라 그래프에는 나오지 않는다.
 * '노트로 만들기' 하나로 개념 노트에 이어진다.
 */
export function BoardView() {
  const ws = useWs()
  const [kind, setKind] = useState<PostKind | 'all'>('all')
  const [hideMoved, setHideMoved] = useState(false)
  const [composing, setComposing] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  const [editing, setEditing] = useState<string | null>(null)

  const cards = ws.model.posts.filter((p) => (kind === 'all' || p.kind === kind) && (!hideMoved || !p.noteId))
  const open = openId ? ws.model.postById.get(openId) ?? null : null

  return (
    <div className="thin-scroll h-full overflow-y-auto">
      <div className="px-6 pb-24 pt-6 md:px-10">
        <ViewHeader title="이야기거리 판" desc="훈련하다 모르겠던 것, 작업에서 맞춰 볼 것, 맡아 온 발제를 올려 두고 같이 이야기해요.">
          {!composing && (
            <Button onClick={() => setComposing(true)}>
              <Plus /> 이야기거리 올리기
            </Button>
          )}
        </ViewHeader>

        {composing && (
          <div className="reading">
            <PostForm post={null} onDone={() => setComposing(false)} />
          </div>
        )}

        <div className="mt-5 flex flex-wrap items-center gap-1.5">
          <FilterChip active={kind === 'all'} onClick={() => setKind('all')}>전체 {ws.model.posts.length}</FilterChip>
          {POST_KIND_LIST.map((k) => (
            <FilterChip key={k} active={kind === k} onClick={() => setKind(k)}>
              {POST_KINDS[k].label} {ws.model.posts.filter((p) => p.kind === k).length}
            </FilterChip>
          ))}
          <span className="mx-1 h-5 w-px bg-line" />
          <FilterChip active={hideMoved} onClick={() => setHideMoved((v) => !v)}>노트로 옮긴 것 숨기기</FilterChip>
        </div>

        {cards.length === 0 && (
          <p className="mt-6 reading rounded-lg border border-dashed border-line-strong px-4 py-6 text-sm text-ink-2">
            {ws.model.posts.length === 0 ? '아직 올라온 이야기거리가 없어요. 훈련하다 걸린 것을 키워드 하나로 올려 보세요.' : '이 조건에 맞는 카드가 없어요.'}
          </p>
        )}

        {open && (
          <div className="mt-5 reading">
            {editing === open.id ? (
              <PostForm post={open} onDone={() => setEditing(null)} />
            ) : (
              <PostDetail post={open} onEdit={() => setEditing(open.id)} onClose={() => setOpenId(null)} />
            )}
          </div>
        )}

        <ul className="mt-5 grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-3">
          {cards.map((p) => (
            <li key={p.id}>
              <PostCard post={p} active={p.id === openId} onOpen={() => setOpenId(p.id === openId ? null : p.id)} />
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

function snippet(body: string): string {
  return displayThought(body.replace(/^#+\s*/gm, '').replace(/^[-*>]\s+/gm, ''))
    .split('\n')
    .filter((l) => l.trim())
    .join(' ')
}

function PostCard({ post, active, onOpen }: { post: Post; active: boolean; onOpen: () => void }) {
  const ws = useWs()
  const note = post.noteId ? ws.model.byId.get(post.noteId) : null
  const replyCount = ws.model.repliesOf.get(`post:${post.id}`)?.length ?? 0
  return (
    <div
      role="button"
      tabIndex={0}
      aria-pressed={active}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onOpen()
        }
      }}
      className={cn(
        'flex h-full min-h-36 cursor-pointer flex-col rounded-lg border bg-raised p-3.5 text-left outline-offset-2 transition-colors focus-visible:outline-2 focus-visible:outline-ring',
        active ? 'border-accent' : 'border-line hover:border-line-strong',
        note && 'bg-surface',
      )}
    >
      <p className="flex items-center gap-1.5 text-xs text-ink-3">
        {POST_KINDS[post.kind].label}
        {isNew(ws, 'board', post.createdBy, post.createdAt) && <span className="rounded bg-accent-soft px-1.5 text-[11px] font-semibold text-accent">새</span>}
      </p>
      <p className={cn('mt-1 text-lg font-semibold leading-snug break-keep', note ? 'text-ink-2' : 'text-ink')}>{post.title}</p>
      {post.body && <p className="mt-1.5 line-clamp-3 text-[13px] leading-relaxed text-ink-2">{snippet(post.body)}</p>}
      <span className="flex-1" />
      <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-3">
        <PersonName person={post.createdBy} />
        <span>{shortDay(post.date)}</span>
        {replyCount > 0 && <span>답글 {replyCount}</span>}
        {note && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              ws.open({ kind: 'note', id: note.id })
            }}
            className="ml-auto flex items-center gap-0.5 text-accent hover:underline"
          >
            노트로 옮김 <ArrowUpRight className="size-3.5" strokeWidth={1.75} aria-hidden />
          </button>
        )}
      </p>
    </div>
  )
}

function PostDetail({ post, onEdit, onClose }: { post: Post; onEdit: () => void; onClose: () => void }) {
  const ws = useWs()
  const mine = post.createdBy.uid === ws.user.uid
  const ev = post.eventId ? ws.model.events.find((e) => e.id === post.eventId) : null
  const note = post.noteId ? ws.model.byId.get(post.noteId) : null
  const existing = ws.model.byId.get(ws.model.idOf(post.title))

  // 노트로 만들기: 같은 이름의 개념 노트로 잇는다. 없으면 만들고, 본문이 비었을 때만 카드 글을 참고로 한 번 넣어 준다
  const makeNote = () =>
    ws.run(async () => {
      const id = await ws.store.addKeyword(ws.user, post.title, { asThrower: true })
      const target = ws.model.byId.get(id)
      if (!target?.body && post.body.trim()) {
        const quoted = post.body
          .split('\n')
          .map((l) => `> ${l}`)
          .join('\n')
        await ws.store.updateBody(ws.user, id, `> 이야기거리 판에서 (${POST_KINDS[post.kind].label}, ${post.createdBy.name})\n${quoted}\n\n`)
      }
      await ws.store.markPostNote(ws.user, post.id, id)
      ws.open({ kind: 'note', id })
    }, '노트로 옮겼어요')

  return (
    <article aria-label={`${post.title} 자세히`} className="rounded-lg border border-accent/40 bg-raised p-4">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-xs text-ink-3">{POST_KINDS[post.kind].label}</p>
          <h2 className="mt-0.5 text-xl font-bold text-ink">{post.title}</h2>
        </div>
        {mine && (
          <>
            <Button size="icon" variant="ghost" className="size-8" aria-label="카드 고치기" onClick={onEdit}>
              <Pencil />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              className="size-8"
              aria-label="카드 지우기"
              onClick={() =>
                void ws.remove(async () => {
                  const t = await ws.store.removePost(ws.user, post.id)
                  onClose()
                  return t
                }, '카드를 지웠어요')
              }
            >
              <Trash2 />
            </Button>
          </>
        )}
        <Button size="sm" variant="ghost" onClick={onClose}>
          접기
        </Button>
      </div>
      <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-ink-2">
        <PersonName person={post.createdBy} />
        <span>{shortDay(post.date)}</span>
        {ev && (
          <button type="button" onClick={() => ws.open({ kind: 'calendar' })} className="flex items-center gap-1 hover:text-accent">
            <CalendarDays className="size-3.5" strokeWidth={1.75} aria-hidden />
            {ev.title}
          </button>
        )}
      </p>
      {post.body && (
        <div className="mt-3">
          <Markdown text={post.body} exists={(x) => ws.model.byId.has(x)} onLink={(t) => ws.openTitle(t)} />
        </div>
      )}
      <div className="mt-4 border-t border-line pt-3">
        <p className="mb-1.5 text-xs font-semibold text-ink-3">답글</p>
        <Replies target="post" targetId={post.id} />
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-3">
        {note ? (
          <Button size="sm" variant="outline" onClick={() => ws.open({ kind: 'note', id: note.id })}>
            <FileText /> 옮긴 노트 열기: {note.text}
          </Button>
        ) : (
          <>
            <Button size="sm" onClick={() => void makeNote()}>
              <FileText /> 노트로 만들기
            </Button>
            <span className="text-xs text-ink-3">
              {existing ? `이미 있는 '${existing.text}' 노트로 이어져요` : `'${post.title}' 개념 노트가 새로 생겨요`}
            </span>
          </>
        )}
      </div>
    </article>
  )
}

function PostForm({ post, onDone }: { post: Post | null; onDone: () => void }) {
  const ws = useWs()
  const [v, setV] = useState<PostInput>(
    post
      ? { kind: post.kind, title: post.title, date: post.date, eventId: post.eventId, body: post.body }
      : { kind: 'question', title: '', date: todayKey(), eventId: null, body: '' },
  )
  const save = async () => {
    const ok = await ws.run(
      () => (post ? ws.store.updatePost(ws.user, post.id, v) : ws.store.addPost(ws.user, v).then(() => undefined)),
      post ? '카드를 고쳤어요' : '이야기거리를 올렸어요',
    )
    if (ok && !post) void ws.store.notify(ws.user, { kind: 'board', title: `새 ${POST_KINDS[v.kind].label}: ${v.title}`, body: `${ws.user.name}님이 이야기거리 판에 올렸어요` })
    if (ok) onDone()
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
      aria-label={post ? '카드 고치기' : '이야기거리 올리기'}
      className="mt-4 space-y-2.5 rounded-lg border border-accent/40 bg-raised p-3.5"
    >
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="종류">
        {POST_KIND_LIST.map((k) => (
          <FilterChip key={k} active={v.kind === k} onClick={() => setV({ ...v, kind: k })}>
            {POST_KINDS[k].label}
            <span className="font-normal text-ink-3">· {POST_KINDS[k].hint}</span>
          </FilterChip>
        ))}
      </div>
      <Input
        autoFocus
        value={v.title}
        onChange={(e) => setV({ ...v, title: e.target.value })}
        placeholder="핵심 키워드 (예: 듣는 척과 정말 듣기)"
        aria-label="핵심 키워드"
        maxLength={60}
        className="h-11 text-base font-semibold"
      />
      <div className="flex flex-wrap items-center gap-2">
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
        autoFocus={false}
        label="설명"
        placeholder="무엇이 걸렸는지, 같이 이야기하고 싶은 것을 적어요. [[개념]]을 적으면 그 노트와 이어져요."
      />
      <div className="flex items-center gap-1.5">
        <Button size="sm" type="submit" disabled={!v.title.trim()}>
          {post ? '고치기' : '올리기'}
        </Button>
        <Button size="sm" variant="ghost" onClick={onDone}>
          그만두기
        </Button>
      </div>
    </form>
  )
}
