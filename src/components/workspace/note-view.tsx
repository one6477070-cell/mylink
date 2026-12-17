'use client'

import { BookOpen, CalendarClock, ChevronRight, Hash, Layers, Pencil, Pin, PinOff, Trash2, UserRound, Users, type LucideIcon, PencilLine } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { canRemove, otherEnd } from '@/lib/graph'
import { BODY_MAX, displayThought, findTags } from '@/lib/keyword'
import { formatWhen } from '@/lib/misc'
import type { Fragment } from '@/lib/types'
import { useWs, whoDid } from './context'
import { LinkEditor } from './link-editor'
import { Markdown, toggleTaskLine } from './markdown'
import { TitleInput } from './rename'
import { RevisionsButton } from './revisions'
import { saveStateText, useAutosave } from './autosave'

/** 노트 탭: 제목, 속성, 본문(읽기 ↔ 편집) */
export function NoteView({ id, edit = false }: { id: string; edit?: boolean }) {
  const ws = useWs()
  const f = ws.model.byId.get(id)
  if (!f) {
    return (
      <div className="px-10 py-10 text-ink-2">
        이 노트는 지워졌어요.{' '}
        <button type="button" className="text-accent underline-offset-2 hover:underline" onClick={() => ws.open({ kind: 'graph' })}>
          그래프로 가기
        </button>
      </div>
    )
  }
  return <NoteBody key={f.id} f={f} edit={edit} />
}

function NoteBody({ f, edit }: { f: Fragment; edit: boolean }) {
  const ws = useWs()
  // 새 노트를 만들고 넘어오면 곧장 본문 고치기 (옵시디언처럼)
  const [editing, setEditing] = useState(edit && f.kind === 'keyword')
  const [draft, setDraft] = useState(f.body)
  const [base, setBase] = useState(f.updatedAt)
  const [confirmRemove, setConfirmRemove] = useState(false)
  const [renaming, setRenaming] = useState(false)
  const isNote = f.kind === 'keyword'
  const pinned = ws.settings.pinned.includes(f.id)
  const tags = findTags(isNote ? f.body : f.text)
  const parents = (ws.model.linksOf.get(f.id) ?? []).filter((l) => l.rel === 'includes' && l.from && l.from !== f.id).map((l) => l.from!)
  const children = (ws.model.linksOf.get(f.id) ?? []).filter((l) => l.rel === 'includes' && l.from === f.id).map((l) => otherEnd(l, f.id))
  const alsoThrown = Object.entries(f.throwers).filter(([uid]) => uid !== f.createdBy.uid)
  // 내가 고치는 동안 다른 사람이 저장했는지
  const conflict = editing && f.updatedAt !== base && f.updatedBy !== null && f.updatedBy.uid !== ws.user.uid

  const startEdit = () => {
    setDraft(f.body)
    setBase(f.updatedAt)
    setEditing(true)
  }
  // 쓰는 대로 저장한다. 남이 그사이 고쳤으면(충돌 안내 중) 저절로 덮어쓰지 않고 멈춘다
  const auto = useAutosave({
    value: draft,
    saved: f.body,
    active: editing && !conflict,
    // 그사이 남이 고친 걸 알고(안내가 보이는 채로) 저장하면 덮어쓰기, 아니면 처음 본 판 기준으로 확인
    save: (v) => ws.run(() => ws.store.updateBody(ws.user, f.id, v, conflict ? f.updatedAt : base)),
  })
  /** 저장하고 읽기로 */
  const save = async () => {
    if (await auto.flush()) setEditing(false)
  }

  return (
    <article className="thin-scroll h-full overflow-y-auto">
      <div className="reading px-6 pb-24 pt-6 md:px-12">
        <div className="flex items-center gap-2 text-[13px] text-ink-3">
          <span>{isNote ? '개념 노트' : '메모'}</span>
          {parents.slice(0, 1).map((p) => (
            <span key={p} className="flex items-center gap-2">
              <ChevronRight className="size-3.5" strokeWidth={1.75} aria-hidden />
              <button type="button" className="hover:text-ink" onClick={() => ws.open({ kind: 'note', id: p })}>
                {ws.model.byId.get(p)?.text}
              </button>
            </span>
          ))}
          <span className="flex-1" />
          <Button
            size="sm"
            variant="ghost"
            aria-pressed={pinned}
            title={pinned ? '고정 풀기' : '왼쪽 위에 고정'}
            onClick={() => ws.togglePin(f.id)}
          >
            {pinned ? <PinOff /> : <Pin />}
            <span className="max-sm:sr-only">{pinned ? '고정 풀기' : '고정'}</span>
          </Button>
          {isNote && !editing && f.updatedBy && (
            <RevisionsButton target={{ kind: 'note', id: f.id }} stamp={f.updatedAt} onRestore={(body) => ws.store.updateBody(ws.user, f.id, body)} />
          )}
          {isNote &&
            (editing ? (
              <Button size="sm" variant="ghost" onClick={() => void save()}>
                <BookOpen /> 읽기
              </Button>
            ) : (
              <Button size="sm" variant="ghost" onClick={startEdit}>
                <Pencil /> 고치기
              </Button>
            ))}
        </div>

        {isNote && renaming ? (
          <TitleInput id={f.id} onDone={() => setRenaming(false)} className="mt-3" />
        ) : (
          <div className="group/title mt-3 flex items-start gap-1.5">
            <h1 className="min-w-0 text-[28px] font-bold leading-tight text-ink" onDoubleClick={isNote ? () => setRenaming(true) : undefined}>
              {isNote ? f.text : '메모'}
            </h1>
            {isNote && (
              <button
                type="button"
                onClick={() => setRenaming(true)}
                aria-label="제목 바꾸기"
                title="제목 바꾸기"
                className="mt-1.5 grid size-7 shrink-0 place-items-center rounded text-ink-3 opacity-0 hover:bg-hover hover:text-ink focus-visible:opacity-100 group-hover/title:opacity-100 max-md:opacity-100"
              >
                <PencilLine className="size-4" strokeWidth={1.75} />
              </button>
            )}
          </div>
        )}
        {isNote && f.aliases?.length > 0 && (
          <p className="mt-1 text-xs text-ink-3">예전 이름: {f.aliases.join(', ')} · 예전 이름으로 쓴 링크도 이 노트로 와요</p>
        )}

        {/* 속성 (옵시디언 프로퍼티처럼) */}
        <dl className="mt-5 space-y-1.5 border-b border-line pb-5 text-sm">
          <Prop icon={UserRound} label="던진 사람">
            {f.createdBy.uid === ws.user.uid ? '나' : f.createdBy.name}
            {alsoThrown.length > 0 && <span className="text-ink-3"> · 같은 개념을 {alsoThrown.map(([, n]) => n).join(', ')}도 던졌어요</span>}
          </Prop>
          <Prop icon={CalendarClock} label="만든 때">
            {formatWhen(f.createdAt)}
          </Prop>
          {/* 기본 틀 (사용자 요청 2026-12-15): 개념 노트는 고친 사람·태그 칸이 비어 있어도 늘 보인다 */}
          {isNote && (
            <Prop icon={Users} label="고친 사람">
              {f.updatedBy ? `${whoDid(f.updatedBy, ws.user)} ${formatWhen(f.updatedAt)}에 고쳤어요` : <span className="text-ink-3">아직 없어요</span>}
            </Prop>
          )}
          {(parents.length > 0 || children.length > 0) && (
            <Prop icon={Layers} label="위계">
              <span className="flex flex-wrap items-center gap-1.5">
                {parents.map((p) => (
                  <Chip key={p} onClick={() => ws.open({ kind: 'note', id: p })}>↑ {ws.model.byId.get(p)?.text}</Chip>
                ))}
                {children.map((c) => (
                  <Chip key={c} onClick={() => ws.open({ kind: 'note', id: c })}>↓ {ws.model.byId.get(c)?.text}</Chip>
                ))}
              </span>
            </Prop>
          )}
          {tags.length === 0 && isNote && (
            <Prop icon={Hash} label="태그">
              <span className="text-ink-3">본문에 #태그를 적으면 여기 모여요</span>
            </Prop>
          )}
          {tags.length > 0 && (
            <Prop icon={Hash} label="태그">
              <span className="flex flex-wrap gap-1.5">
                {tags.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => ws.open({ kind: 'tag', tag: t })}
                    title={`#${t} 모아 보기`}
                    className="rounded-full bg-accent-soft px-2 py-px text-[13px] text-accent hover:underline"
                  >
                    #{t}
                  </button>
                ))}
              </span>
            </Prop>
          )}
        </dl>

        <div className="mt-6">
          {!isNote ? (
            <div className="prose-note whitespace-pre-wrap border-l-[3px] pl-4" style={{ borderColor: ws.model.colorOf(f.createdBy.uid) }}>
              <Markdown text={f.text} exists={(x) => ws.model.byId.has(x)} onLink={(t) => ws.openTitle(t)} />
            </div>
          ) : editing ? (
            <>
              {conflict && (
                <div role="alert" className="mb-3 rounded-lg border border-warn-line bg-warn p-3 text-sm leading-relaxed text-ink">
                  <p className="font-semibold">그 사이 {f.updatedBy?.name}님이 이 노트를 고쳤어요.</p>
                  <p className="mt-0.5 text-ink-2">저장하면 내 글로 덮어써요. 덮어써도 상대 글은 고친 기록에 남아요.</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <Button size="sm" variant="outline" onClick={() => {
                      setDraft(`${f.body}\n\n---\n${draft}`)
                      setBase(f.updatedAt)
                    }}>
                      상대 글 위에 내 글 붙이기
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => {
                      setDraft(f.body)
                      setBase(f.updatedAt)
                    }}>
                      내 수정 버리고 새 글 불러오기
                    </Button>
                  </div>
                </div>
              )}
              <LinkEditor
                value={draft}
                onChange={setDraft}
                onSave={() => void save()}
                onCancel={() => void save()}
                maxLength={BODY_MAX}
                label={`${f.text} 본문`}
                startAtEnd
                placeholder={'이 개념을 내 말로 정리해 보세요.\n\n## 핵심\n- 다른 개념은 [[정서 기억]]처럼 쓰면 링크가 돼요\n- #태그 로 묶을 수 있어요'}
              />
              <div className="sticky bottom-3 mt-3 flex items-center gap-2 rounded-lg border border-line bg-raised/95 p-2 shadow-sm backdrop-blur">
                <Button size="sm" onClick={() => void save()}>
                  저장하고 읽기
                </Button>
                <span role="status" className="text-xs text-ink-2">{conflict ? '그사이 다른 사람이 고쳐서 자동 저장을 멈췄어요' : saveStateText(auto.state, auto.dirty)}</span>
                <span className="ml-auto pr-1 text-xs text-ink-3 max-sm:hidden">[[ 링크 · / 메뉴 · 스터디원 누구나 고칠 수 있어요</span>
              </div>
            </>
          ) : f.body ? (
            <div onDoubleClick={startEdit} data-note-body>
              <Markdown
                text={f.body}
                exists={(x) => ws.model.byId.has(x)}
                onLink={(t) => ws.openTitle(t)}
                onToggleTask={(line, checked) => void ws.run(() => ws.store.updateBody(ws.user, f.id, toggleTaskLine(f.body, line, checked)))}
              />
            </div>
          ) : (
            <button type="button" onClick={startEdit} className="w-full rounded-lg border border-dashed border-line-strong px-4 py-6 text-left text-sm text-ink-2 hover:bg-hover">
              아직 본문이 없어요. 눌러서 이 개념을 한 단락으로 정리해 보세요.
            </button>
          )}
        </div>

        {canRemove(ws.model, f.id, ws.user.uid) && !editing && (
          <div className="mt-16 flex items-center gap-2 border-t border-line pt-4">
            {confirmRemove ? (
              <>
                <Button size="sm" variant="danger" onClick={() => void ws.remove(async () => {
                  const t = await ws.store.removeFragment(ws.user, f.id)
                  ws.select(null)
                  return t
                }, '지웠어요')}>
                  지우기
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setConfirmRemove(false)}>
                  그만두기
                </Button>
                <span className="text-xs text-ink-3">지운 노트는 휴지통에서 되돌릴 수 있어요.</span>
              </>
            ) : (
              <Button size="sm" variant="ghost" onClick={() => setConfirmRemove(true)}>
                <Trash2 /> 이 노트 지우기
              </Button>
            )}
          </div>
        )}
        {isNote && !editing && f.body && (
          <p className="mt-6 text-xs text-ink-3">본문을 두 번 누르거나 ‘고치기’를 누르면 고칠 수 있어요. 글은 {displayThought(f.body).length}자예요.</p>
        )}
      </div>
    </article>
  )
}

export function Prop({ icon: Icon, label, children }: { icon: LucideIcon; label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[7.5rem_1fr] items-start gap-2">
      <dt className="flex items-center gap-2 pt-px text-ink-3">
        <Icon className="size-4" strokeWidth={1.75} aria-hidden />
        {label}
      </dt>
      <dd className="min-w-0 text-ink">{children}</dd>
    </div>
  )
}

function Chip({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="rounded-md border border-line bg-raised px-2 py-0.5 text-[13px] text-ink hover:border-accent/40 hover:text-accent">
      {children}
    </button>
  )
}
