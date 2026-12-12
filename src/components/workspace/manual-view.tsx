'use client'

import { BookOpen, Lock, LockOpen, Pencil, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { MANUAL_TEMPLATE } from '@/lib/entries'
import { BODY_MAX } from '@/lib/keyword'
import { formatWhen } from '@/lib/misc'
import { PersonName, ViewHeader } from './bits'
import { useWs } from './context'
import { LinkEditor } from './link-editor'
import { Markdown, toggleTaskLine } from './markdown'
import { RevisionsButton } from './revisions'
import { saveStateText, useAutosave } from './autosave'
import { changeSummary, diffLines, lastSeenManual, rememberManual, type DiffLine } from './seen'

/** 스터디 매뉴얼: 스터디에 한 편. 누구나 고치고, 마지막으로 고친 사람이 남는다 */
export function ManualView() {
  const ws = useWs()
  const manual = ws.model.manual
  const [editing, setEditing] = useState(false)
  // 지난번 본 뒤 다른 사람이 고친 곳 (이번에 열었을 때 한 번 정한다)
  const [changes, setChanges] = useState<{ lines: DiffLine[]; by: string; at: number } | null>(() => {
    const before = lastSeenManual(ws.user.uid)
    if (before === null || !manual?.updatedBy || manual.updatedBy.uid === ws.user.uid || before === manual.body) return null
    const lines = diffLines(before, manual.body)
    return lines.some((l) => l.op !== 'same' && l.text.trim()) ? { lines, by: manual.updatedBy.name, at: manual.updatedAt } : null
  })
  // 지금 보이는 매뉴얼을 '본 것'으로 적는다 (다음에 열 때 견줄 기준)
  const seenBody = manual?.body
  useEffect(() => {
    if (seenBody !== undefined) rememberManual(ws.user.uid, seenBody)
  }, [ws.user.uid, seenBody])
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
    if (draft.trim() !== startBody.trim())
      void ws.store.notify(ws.user, { kind: 'manual', title: '스터디 매뉴얼이 바뀌었어요', body: `${ws.user.name}님 · ${changeSummary(startBody, draft)}` })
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

        {changes && !editing && <ManualChanges changes={changes} onClose={() => setChanges(null)} />}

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
            <div onDoubleClick={() => start(manual.body)}>
              <Markdown
                text={manual.body}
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

/** 지난번 본 뒤 바뀐 줄만 보여 준다. 더한 줄은 강조 바탕, 뺀 줄은 줄을 그어 흐리게 (색 대신 기호 +/−도 함께) */
function ManualChanges({ changes, onClose }: { changes: { lines: DiffLine[]; by: string; at: number }; onClose: () => void }) {
  const shown: (DiffLine & { head: string })[] = []
  let head = ''
  for (const l of changes.lines) {
    const h = /^#{1,6}\s+(.*)$/.exec(l.text)
    if (h && l.op !== 'del') head = h[1].trim()
    if (l.op !== 'same' && l.text.trim()) shown.push({ ...l, head })
  }
  const MAX = 40
  return (
    <section aria-label="지난번 본 뒤 바뀐 곳" className="mt-4 rounded-lg border border-line bg-raised p-3">
      <div className="flex items-start gap-2">
        <p className="flex-1 text-sm text-ink">
          <span className="font-semibold">지난번 보신 뒤 바뀐 곳</span>
          <span className="text-ink-2"> · {changes.by}님 · {formatWhen(changes.at)}</span>
        </p>
        <button type="button" onClick={onClose} aria-label="바뀐 곳 닫기" className="grid size-7 place-items-center rounded-md text-ink-2 hover:bg-hover">
          <X className="size-4" strokeWidth={1.75} />
        </button>
      </div>
      <ul className="mt-2 space-y-0.5 text-[13.5px] leading-relaxed">
        {shown.slice(0, MAX).map((l, i) => (
          <li key={i} className={l.op === 'add' ? 'rounded bg-accent-soft px-2 text-ink' : 'px-2 text-ink-3 line-through'}>
            <span aria-label={l.op === 'add' ? '더함' : '뺌'} className="mr-1.5 inline-block w-3 font-semibold no-underline">{l.op === 'add' ? '+' : '−'}</span>
            {l.head && (i === 0 || shown[i - 1].head !== l.head) && <span className="mr-1.5 text-xs text-ink-2 no-underline">[{l.head}]</span>}
            {l.text}
          </li>
        ))}
      </ul>
      {shown.length > MAX && <p className="mt-1 px-2 text-xs text-ink-3">그 밖에 {shown.length - MAX}줄이 더 바뀌었어요. 전체는 ‘고친 기록’에서 봐요.</p>}
    </section>
  )
}
