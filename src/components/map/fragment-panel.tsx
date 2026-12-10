'use client'

import { X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Tape } from '@/components/tape'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/input'
import { canRemove, fragmentLabel, otherEnd, type MapModel } from '@/lib/graph'
import { BODY_MAX, displayThought } from '@/lib/keyword'
import { formatDay, formatWhen } from '@/lib/misc'
import { arrowFrom, relationFrom } from '@/lib/relations'
import type { Fragment, Link, Person } from '@/lib/types'
import { FragmentSearch } from './fragment-search'
import { LinkedText } from './linked-text'
import { RelationSelect, choiceOf, type RelationChoice } from './relation-select'

type Props = {
  model: MapModel
  fragment: Fragment
  user: Person
  picking: boolean
  onClose: () => void
  onSelect: (id: string) => void
  /** 본문의 [[링크]]가 아직 없는 노트일 때: 그 노트를 던지고 연다 */
  onCreateNote: (label: string) => void
  onStartPicking: (choice: RelationChoice) => void
  onConnect: (id: string, choice: RelationChoice) => void
  onThrowAndConnect: (label: string, choice: RelationChoice) => void
  onChangeRelation: (link: Link, choice: RelationChoice) => void
  onDisconnect: (linkId: string) => void
  onSaveBody: (body: string) => Promise<boolean>
  onRemove: () => void
}

/** 노트 하나를 눌렀을 때: 본문, 관계, 백링크, 잇기 */
export function FragmentPanel({
  model,
  fragment,
  user,
  picking,
  onClose,
  onSelect,
  onCreateNote,
  onStartPicking,
  onConnect,
  onThrowAndConnect,
  onChangeRelation,
  onDisconnect,
  onSaveBody,
  onRemove,
}: Props) {
  const [confirmRemove, setConfirmRemove] = useState(false)
  const [choice, setChoice] = useState<RelationChoice>({ rel: 'related', out: true })
  const links = useMemo(() => model.linksOf.get(fragment.id) ?? [], [model, fragment.id])
  const backlinks = model.backlinks.get(fragment.id) ?? []
  const unresolved = model.unresolved.get(fragment.id) ?? []
  const isNote = fragment.kind === 'keyword'
  const author = fragment.createdBy
  const alsoThrown = Object.entries(fragment.throwers).filter(([uid]) => uid !== author.uid)
  const who = (p: Person) => (p.uid === user.uid ? '내가' : `${p.name}님이`)

  // 이미 내가 이은 노트와 자기 자신은 잇기 후보에서 뺀다
  const exclude = useMemo(
    () =>
      new Set([
        fragment.id,
        ...links.filter((l) => l.createdBy.uid === user.uid).map((l) => otherEnd(l, fragment.id)),
      ]),
    [fragment.id, links, user.uid],
  )

  return (
    <section
      aria-label="노트 자세히"
      className="absolute z-30 flex flex-col overflow-hidden border-floor-line bg-floor-raised shadow-[0_-12px_40px_rgb(0_0_0/0.4)] max-md:inset-x-0 max-md:bottom-0 max-md:max-h-[70dvh] max-md:rounded-t-xl max-md:border-t md:bottom-4 md:right-4 md:top-[4.5rem] md:w-[24rem] md:rounded-xl md:border"
    >
      <div className="flex items-center justify-between py-1.5 pl-4 pr-2">
        <p className="text-sm text-chalk-dim">{isNote ? '개념 노트' : '메모'}</p>
        <Button variant="ghost" size="icon" onClick={onClose} aria-label="닫기">
          <X />
        </Button>
      </div>

      <div className="overflow-y-auto overscroll-contain px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        {isNote ? (
          <h2>
            <Tape className="-rotate-1 text-[28px]">{fragment.text}</Tape>
          </h2>
        ) : (
          <h2
            className="border-l-[3px] pl-3 text-[17px] leading-relaxed text-chalk"
            style={{ borderColor: model.colorOf(author.uid) }}
          >
            {displayThought(fragment.text)}
          </h2>
        )}

        <p className="mt-3 text-sm leading-relaxed text-chalk-dim">
          {who(author)} {formatWhen(fragment.createdAt)}에 던졌어요.
        </p>
        {alsoThrown.length > 0 && (
          <p className="mt-1 text-sm leading-relaxed text-chalk-dim">
            같은 개념을 {alsoThrown.map(([uid, name]) => (uid === user.uid ? '나' : `${name}님`)).join(', ')}도
            던졌어요.
          </p>
        )}

        {isNote && (
          <NoteBody
            key={fragment.updatedAt}
            model={model}
            fragment={fragment}
            user={user}
            unresolved={unresolved}
            onSelect={onSelect}
            onCreateNote={onCreateNote}
            onSave={onSaveBody}
          />
        )}

        <h3 className="mt-6 text-sm font-semibold text-chalk">관계 {links.length}</h3>
        {links.length === 0 ? (
          <p className="mt-2 text-sm leading-relaxed text-chalk-dim">
            {backlinks.length > 0 ? '아직 이은 선은 없어요.' : '아직 아무도 잇지 않은 외딴 노트예요.'}
          </p>
        ) : (
          <ul className="mt-1 divide-y divide-floor-line">
            {links.map((l) => {
              const other = model.byId.get(otherEnd(l, fragment.id))
              if (!other) return null
              const mine = l.createdBy.uid === user.uid
              return (
                <li key={l.id} className="flex items-start gap-3 py-2.5">
                  <span aria-hidden className="mt-[0.6rem] h-[5px] w-4 shrink-0" style={{ background: model.colorOf(l.createdBy.uid) }} />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-chalk-dim">
                      <span className="font-semibold text-chalk">
                        {arrowFrom(l, fragment.id)} {relationFrom(l, fragment.id)}
                      </span>
                    </p>
                    <button
                      type="button"
                      onClick={() => onSelect(other.id)}
                      className="line-clamp-2 text-left text-chalk underline-offset-2 hover:underline"
                    >
                      {other.kind === 'keyword' ? (
                        <Tape className="text-[19px]">{other.text}</Tape>
                      ) : (
                        fragmentLabel(other, 60)
                      )}
                    </button>
                    <p className="text-xs text-chalk-dim">
                      {who(l.createdBy)} {formatDay(l.createdAt)}에 이음
                    </p>
                    {mine && (
                      <RelationSelect
                        compact
                        value={choiceOf(l, fragment.id)}
                        onChange={(c) => onChangeRelation(l, c)}
                        label={`${fragmentLabel(other, 20)}와의 관계 바꾸기`}
                        className="mt-1.5"
                      />
                    )}
                  </div>
                  {mine && (
                    <Button variant="ghost" size="sm" onClick={() => onDisconnect(l.id)} aria-label={`${fragmentLabel(other, 20)} 쪽 선 끊기`}>
                      끊기
                    </Button>
                  )}
                </li>
              )
            })}
          </ul>
        )}

        {backlinks.length > 0 && (
          <>
            <h3 className="mt-6 text-sm font-semibold text-chalk">백링크 {backlinks.length}</h3>
            <p className="mt-1 text-xs text-chalk-dim">다른 노트 본문에서 이 노트를 [[링크]]로 불렀어요.</p>
            <ul className="mt-2 flex flex-wrap gap-2">
              {backlinks.map((id) => {
                const f = model.byId.get(id)
                if (!f) return null
                return (
                  <li key={id}>
                    <button type="button" onClick={() => onSelect(f.id)} className="hover:opacity-85">
                      <Tape className="text-[17px]">{f.text}</Tape>
                    </button>
                  </li>
                )
              })}
            </ul>
          </>
        )}

        <h3 className="mt-6 text-sm font-semibold text-chalk">잇기</h3>
        <RelationSelect value={choice} onChange={setChoice} label="이을 관계" className="mt-2" />
        <FragmentSearch
          inline
          model={model}
          exclude={exclude}
          onPick={(id) => onConnect(id, choice)}
          onCreate={(label) => onThrowAndConnect(label, choice)}
          placeholder="이을 노트 찾기"
          label="이을 노트 찾기"
          className="mt-2"
        />
        <Button variant="outline" size="sm" className="mt-2" onClick={() => onStartPicking(choice)} disabled={picking}>
          {picking ? '지도에서 고르는 중' : '지도에서 골라 잇기'}
        </Button>

        {canRemove(model, fragment.id, user.uid) && (
          <div className="mt-8 flex flex-wrap items-center gap-2">
            {confirmRemove ? (
              <>
                <Button variant="danger" size="sm" onClick={onRemove}>
                  지우기
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setConfirmRemove(false)}>
                  그만두기
                </Button>
                <span className="text-xs text-chalk-dim">지우면 되돌릴 수 없어요.</span>
              </>
            ) : (
              <Button variant="ghost" size="sm" onClick={() => setConfirmRemove(true)}>
                이 노트 지우기
              </Button>
            )}
          </div>
        )}
      </div>
    </section>
  )
}

/** 개념 노트 본문: 읽을 때는 [[링크]]가 눌리고, 고칠 때는 글 상자 */
function NoteBody({
  model,
  fragment,
  user,
  unresolved,
  onSelect,
  onCreateNote,
  onSave,
}: {
  model: MapModel
  fragment: Fragment
  user: Person
  unresolved: string[]
  onSelect: (id: string) => void
  onCreateNote: (label: string) => void
  onSave: (body: string) => Promise<boolean>
}) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(fragment.body)
  const [pending, setPending] = useState(false)

  const save = async () => {
    setPending(true)
    const ok = await onSave(draft)
    setPending(false)
    if (ok) setEditing(false)
  }

  if (editing) {
    return (
      <div className="mt-5">
        <Textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          maxLength={BODY_MAX}
          rows={9}
          autoFocus
          aria-label={`${fragment.text} 본문`}
          placeholder="이 개념을 내 말로 정리해 보세요. 다른 개념은 [[정서 기억]]처럼 쓰면 이어져요."
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation()
              setEditing(false)
            }
          }}
        />
        <p className="mt-1 text-xs leading-relaxed text-chalk-dim">
          [[개념]]을 쓰면 그 노트로 가는 링크가 되고, 그 노트에는 백링크가 생겨요. 스터디원 누구나 고칠 수 있어요.
        </p>
        <div className="mt-2 flex gap-2">
          <Button size="sm" onClick={() => void save()} disabled={pending}>
            저장
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setDraft(fragment.body)
              setEditing(false)
            }}
          >
            그만두기
          </Button>
        </div>
      </div>
    )
  }

  const editor = fragment.updatedBy
  return (
    <div className="mt-5">
      {fragment.body ? (
        <div className="whitespace-pre-wrap text-[15px] leading-relaxed text-chalk">
          <LinkedText text={fragment.body} model={model} onOpen={onSelect} onCreate={onCreateNote} />
        </div>
      ) : (
        <p className="text-sm leading-relaxed text-chalk-dim">아직 본문이 없어요. 이 개념을 한 단락으로 정리해 보세요.</p>
      )}
      {unresolved.length > 0 && (
        <p className="mt-2 text-xs leading-relaxed text-chalk-dim">
          아직 없는 노트 {unresolved.length}개: 점선 링크를 누르면 새 노트로 던져요.
        </p>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
          {fragment.body ? '본문 고치기' : '본문 쓰기'}
        </Button>
        {editor && (
          <span className="text-xs text-chalk-dim">
            {editor.uid === user.uid ? '내가' : `${editor.name}님이`} {formatWhen(fragment.updatedAt)}에 고쳤어요
          </span>
        )}
      </div>
    </div>
  )
}
