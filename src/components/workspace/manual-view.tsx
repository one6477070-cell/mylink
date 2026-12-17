'use client'

import { ArrowDown, BookOpen, CheckCheck, Lock, LockOpen, Pencil, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { MANUAL_TEMPLATE } from '@/lib/entries'
import { BODY_MAX } from '@/lib/keyword'
import { formatWhen } from '@/lib/misc'
import { cn } from '@/lib/utils'
import { PersonName, ViewHeader } from './bits'
import { useWs } from './context'
import { LinkEditor } from './link-editor'
import { Markdown, toggleTaskLine } from './markdown'
import { RevisionsButton } from './revisions'
import { saveStateText, useAutosave } from './autosave'
import { changeSummary, changedLines, diffLines, lastSeenManual, myLastChange, rememberManual, rememberMyChange, type DiffLine } from './seen'

/** 스터디 매뉴얼: 스터디에 한 편. 누구나 고치고, 마지막으로 고친 사람이 남는다 */
export function ManualView({ jump }: { jump?: number }) {
  const ws = useWs()
  const me = ws.user.uid
  const manual = ws.model.manual
  const body = manual?.body ?? ''
  const [editing, setEditing] = useState(false)
  /*
   * 바뀐 곳 (사용자 요청 2026-12-13: 바뀐 부분은 모두 읽고 공유해야 한다).
   * 남이 고친 것: 내가 '다 읽었어요'를 누른 때의 글과 견준다. 누를 때까지 칠해 두고 새 소식 점도 남는다.
   * 내가 고친 것: 고치기 전과 뒤를 견줘 보여 준다 (닫을 수 있다).
   */
  const [seenBody, setSeenBody] = useState(() => lastSeenManual(me))
  const [mine, setMine] = useState(() => myLastChange(me))
  const [hideMine, setHideMine] = useState(false)
  const changes = useMemo((): Changes | null => {
    if (!manual?.updatedBy) return null
    if (seenBody !== null && seenBody !== body) {
      const lines = diffLines(seenBody, body)
      if (lines.some((l) => l.op !== 'same' && l.text.trim()))
        return { kind: 'others', lines, at: changedLines(seenBody, body), by: manual.updatedBy.uid === me ? '나' : manual.updatedBy.name, when: manual.updatedAt }
    }
    if (mine && mine.after === body && !hideMine) {
      return { kind: 'mine', lines: diffLines(mine.before, mine.after), at: changedLines(mine.before, mine.after), by: '나', when: mine.at }
    }
    return null
  }, [manual, body, seenBody, mine, hideMine, me])

  const bodyRef = useRef<HTMLDivElement>(null)
  /** 바뀐 n번째 줄이 든 블록으로 내려가서 잠깐 반짝인다 */
  const goTo = (line: number) => {
    const els = [...(bodyRef.current?.querySelectorAll<HTMLElement>('[data-line]') ?? [])]
    let best: HTMLElement | null = null
    for (const el of els) {
      const n = Number(el.dataset.line)
      if (n <= line && (!best || n >= Number(best.dataset.line))) best = el
    }
    if (!best) return
    best.scrollIntoView({ behavior: 'smooth', block: 'center' })
    best.classList.remove('md-flash')
    void best.offsetWidth
    best.classList.add('md-flash')
  }
  // 새 소식에서 왔으면 첫 바뀐 곳으로 바로 간다
  const firstChange = changes ? Math.min(...changes.at) : null
  useEffect(() => {
    if (!jump || firstChange === null || !Number.isFinite(firstChange)) return
    const t = window.setTimeout(() => goTo(firstChange), 150)
    return () => window.clearTimeout(t)
    // 열 때 한 번만
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jump])

  const readAll = () => {
    rememberManual(me, body)
    setSeenBody(body)
    ws.markSeen(['manual'])
  }
  const [draft, setDraft] = useState('')
  const [base, setBase] = useState<number | undefined>(undefined)
  // 내가 고치는 동안 다른 사람이 저장했는지
  const conflict = editing && manual !== null && manual.updatedAt !== base && manual.updatedBy !== null && manual.updatedBy.uid !== ws.user.uid

  const admin = ws.model.isAdmin(ws.user.uid)
  const locked = manual?.locked === true
  // 잠긴 매뉴얼은 운영진만 고친다
  const canEdit = !locked || admin

  // 고치기 시작할 때의 글 (다 고친 뒤 바뀐 곳을 알림으로 보낸다)
  const [startBody, setStartBody] = useState('')
  const start = (text: string) => {
    if (!canEdit) return
    setStartBody(manual?.body ?? '')
    setDraft(text)
    setBase(manual?.updatedAt)
    setEditing(true)
  }
  // 쓰는 대로 저장한다. 남이 그사이 고쳤으면(충돌 안내 중) 저절로 덮어쓰지 않고 멈춘다
  const auto = useAutosave({
    value: draft,
    saved: manual?.body ?? '',
    active: editing && !conflict,
    save: (v) => ws.run(() => ws.store.saveManual(ws.user, v, conflict ? manual?.updatedAt : base)),
  })
  const save = async () => {
    if (!(await auto.flush())) return
    setEditing(false)
    if (draft.trim() !== startBody.trim()) {
      // 내가 고친 것: 고치기 전·뒤를 남기고, 내가 쓴 글은 읽은 것으로 친다
      const edit = { before: startBody, after: draft, at: Date.now() }
      rememberMyChange(me, edit)
      setMine(edit)
      setHideMine(false)
      rememberManual(me, draft)
      setSeenBody(draft)
      void ws.store.notify(ws.user, { kind: 'manual', title: '스터디 매뉴얼이 바뀌었어요', body: `${ws.user.name}님 · ${changeSummary(startBody, draft)}` })
    }
  }

  return (
    <div className="thin-scroll h-full overflow-y-auto">
      <div className="reading px-6 pb-24 pt-6 md:px-12">
        <ViewHeader
          title="스터디 매뉴얼"
          desc={locked ? '스터디 규칙과 진행 방법이에요. 운영진이 잠가 둬서 운영진만 고칠 수 있어요.' : '스터디 규칙과 진행 방법을 한 곳에 둬요. 누구나 고칠 수 있어요.'}
        >
          {admin && !editing && (
            <Button variant="ghost" onClick={() => void ws.run(() => ws.store.setManualLock(ws.user, !locked), locked ? '잠금을 풀었어요' : '잠갔어요')}>
              {locked ? <LockOpen /> : <Lock />} {locked ? '잠금 풀기' : '잠그기'}
            </Button>
          )}
          {!admin && locked && (
            <span className="flex items-center gap-1 text-[13px] text-ink-3">
              <Lock className="size-3.5" strokeWidth={1.75} aria-hidden /> 잠김
            </span>
          )}
          {!editing && canEdit && manual?.body.trim() && (
            <Button variant="outline" onClick={() => start(manual.body)}>
              <Pencil /> 고치기
            </Button>
          )}
          {!editing && manual?.updatedBy && (
            <RevisionsButton target={{ kind: 'manual' }} stamp={manual.updatedAt} onRestore={(body) => ws.store.saveManual(ws.user, body)} />
          )}
          {editing && (
            <Button variant="ghost" onClick={() => void save()}>
              <BookOpen /> 읽기
            </Button>
          )}
        </ViewHeader>
        {manual?.updatedBy && !editing && (
          <p className="mt-2 flex items-center gap-1 text-[13px] text-ink-3">
            <PersonName person={manual.updatedBy} />
            <span>님이 {formatWhen(manual.updatedAt)}에 마지막으로 고쳤어요</span>
          </p>
        )}

        {changes && !editing && <ManualChanges changes={changes} onGo={goTo} onDone={changes.kind === 'others' ? readAll : () => setHideMine(true)} />}

        <div className="mt-6">
          {editing ? (
            <>
              {conflict && manual && (
                <div role="alert" className="mb-3 rounded-lg border border-warn-line bg-warn p-3 text-sm leading-relaxed text-ink">
                  <p className="font-semibold">그 사이 {manual.updatedBy?.name}님이 매뉴얼을 고쳤어요.</p>
                  <p className="mt-0.5 text-ink-2">저장하면 내 글로 덮어써요. 덮어써도 상대 글은 고친 기록에 남아요.</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <Button size="sm" variant="outline" onClick={() => {
                      setDraft(`${manual.body}\n\n---\n${draft}`)
                      setBase(manual.updatedAt)
                    }}>
                      상대 글 위에 내 글 붙이기
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => {
                      setDraft(manual.body)
                      setBase(manual.updatedAt)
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
                label="스터디 매뉴얼"
                placeholder="규칙, 진행 순서, 역할, 피드백 주는 법을 적어요."
              />
              <div className="sticky bottom-3 mt-3 flex items-center gap-2 rounded-lg border border-line bg-raised/95 p-2 shadow-sm backdrop-blur">
                <Button size="sm" onClick={() => void save()}>
                  저장하고 읽기
                </Button>
                <span role="status" className="text-xs text-ink-2">{conflict ? '그사이 다른 사람이 고쳐서 자동 저장을 멈췄어요' : saveStateText(auto.state, auto.dirty)}</span>
              </div>
            </>
          ) : manual?.body.trim() ? (
            <div ref={bodyRef} onDoubleClick={() => start(manual.body)}>
              <Markdown
                text={manual.body}
                changed={changes?.at}
                exists={(x) => ws.model.byId.has(x)}
                onLink={(t) => ws.openTitle(t)}
                onToggleTask={canEdit ? (line, checked) => void ws.run(() => ws.store.saveManual(ws.user, toggleTaskLine(manual.body, line, checked))) : undefined}
              />
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-line-strong px-4 py-6 text-sm text-ink-2">
              <p>아직 매뉴얼이 없어요.</p>
              <div className={canEdit ? 'mt-3 flex gap-2' : 'hidden'}>
                <Button size="sm" onClick={() => start(MANUAL_TEMPLATE)}>
                  목차로 시작하기
                </Button>
                <Button size="sm" variant="ghost" onClick={() => start('')}>
                  빈 문서로 쓰기
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

type Changes = { kind: 'others' | 'mine'; lines: DiffLine[]; at: Set<number>; by: string; when: number }

/**
 * 바뀐 줄만 모아 보여 준다. 줄을 누르면 본문의 그 자리로 간다.
 * 더한 줄은 강조 바탕, 뺀 줄은 줄을 그어 흐리게 (색 대신 +/− 기호도 함께)
 */
function ManualChanges({ changes, onGo, onDone }: { changes: Changes; onGo: (line: number) => void; onDone: () => void }) {
  const shown: (DiffLine & { head: string; at: number })[] = []
  let head = ''
  let j = 0
  for (const l of changes.lines) {
    const h = /^#{1,6}\s+(.*)$/.exec(l.text)
    if (h && l.op !== 'del') head = h[1].trim()
    if (l.op !== 'same' && l.text.trim()) shown.push({ ...l, head, at: l.op === 'add' ? j : Math.max(0, j - 1) })
    if (l.op !== 'del') j++
  }
  const MAX = 40
  const others = changes.kind === 'others'
  return (
    <section aria-label="바뀐 곳" className="mt-4 rounded-lg border border-line bg-raised p-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="min-w-0 flex-[1_1_14rem] text-sm text-ink">
          <span className="font-semibold">{others ? '지난번 읽은 뒤 바뀐 곳' : '내가 고친 곳'}</span>
          <span className="text-ink-2">
            {' '}· {changes.by === '나' ? '내가' : `${changes.by}님`} · {formatWhen(changes.when)} · {shown.length}줄
          </span>
        </p>
        <Button size="sm" variant="outline" onClick={() => onGo(shown[0]?.at ?? 0)}>
          <ArrowDown /> 바뀐 곳으로
        </Button>
        {others ? (
          <Button size="sm" onClick={onDone}>
            <CheckCheck /> 다 읽었어요
          </Button>
        ) : (
          <button type="button" onClick={onDone} aria-label="내가 고친 곳 닫기" className="grid size-7 place-items-center rounded-md text-ink-2 hover:bg-hover">
            <X className="size-4" strokeWidth={1.75} />
          </button>
        )}
      </div>
      <ul className="mt-2 space-y-0.5 text-[13.5px] leading-relaxed">
        {shown.slice(0, MAX).map((l, i) => (
          <li key={i}>
            <button
              type="button"
              onClick={() => onGo(l.at)}
              title="본문의 이 자리로 가기"
              className={cn('block w-full rounded px-2 text-left hover:ring-1 hover:ring-line-strong', l.op === 'add' ? 'bg-accent-soft text-ink' : 'text-ink-3')}
            >
              <span aria-label={l.op === 'add' ? '더함' : '뺌'} className="mr-1.5 inline-block w-3 text-center font-semibold">{l.op === 'add' ? '+' : '−'}</span>
              {l.head && (i === 0 || shown[i - 1].head !== l.head) && <span className="mr-1.5 text-xs text-ink-2">[{l.head}]</span>}
              <span className={cn(l.op === 'del' && 'line-through')}>{l.text}</span>
            </button>
          </li>
        ))}
      </ul>
      {shown.length > MAX && <p className="mt-1 px-2 text-xs text-ink-3">그 밖에 {shown.length - MAX}줄이 더 바뀌었어요. 본문에 칠해 둔 곳을 봐 주세요.</p>}
      {others && <p className="mt-2 px-2 text-xs text-ink-2">본문에도 바뀐 곳을 칠해 두었어요. ‘다 읽었어요’를 누르면 칠과 새 소식 점이 사라져요.</p>}
    </section>
  )
}
