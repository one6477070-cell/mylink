'use client'

import { BookOpen, Lock, LockOpen, Pencil } from 'lucide-react'
import { useState } from 'react'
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

/** 스터디 매뉴얼: 스터디에 한 편. 누구나 고치고, 마지막으로 고친 사람이 남는다 */
export function ManualView() {
  const ws = useWs()
  const manual = ws.model.manual
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const [base, setBase] = useState<number | undefined>(undefined)
  // 내가 고치는 동안 다른 사람이 저장했는지
  const conflict = editing && manual !== null && manual.updatedAt !== base && manual.updatedBy !== null && manual.updatedBy.uid !== ws.user.uid

  const admin = ws.model.isAdmin(ws.user.uid)
  const locked = manual?.locked === true
  // 잠긴 매뉴얼은 운영진만 고친다
  const canEdit = !locked || admin

  const start = (text: string) => {
    if (!canEdit) return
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
    if (await auto.flush()) setEditing(false)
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
