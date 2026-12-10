'use client'

import { BookOpen, Pencil } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { MANUAL_TEMPLATE } from '@/lib/entries'
import { BODY_MAX } from '@/lib/keyword'
import { formatWhen } from '@/lib/misc'
import { PersonName, ViewHeader } from './bits'
import { useWs } from './context'
import { LinkEditor } from './link-editor'
import { Markdown } from './markdown'

/** 스터디 매뉴얼: 스터디에 한 편. 누구나 고치고, 마지막으로 고친 사람이 남는다 */
export function ManualView() {
  const ws = useWs()
  const manual = ws.model.manual
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')

  const start = (text: string) => {
    setDraft(text)
    setEditing(true)
  }
  const save = async () => {
    const ok = await ws.run(() => ws.store.saveManual(ws.user, draft), '매뉴얼을 고쳤어요')
    if (ok) setEditing(false)
  }

  return (
    <div className="thin-scroll h-full overflow-y-auto">
      <div className="max-w-[46rem] px-6 pb-24 pt-6 md:px-12">
        <ViewHeader title="스터디 매뉴얼" desc="스터디 규칙과 진행 방법을 한 곳에 둬요. 누구나 고칠 수 있어요.">
          {!editing && manual?.body.trim() && (
            <Button variant="outline" onClick={() => start(manual.body)}>
              <Pencil /> 고치기
            </Button>
          )}
          {editing && (
            <Button variant="ghost" onClick={() => setEditing(false)}>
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
              <LinkEditor
                value={draft}
                onChange={setDraft}
                onSave={() => void save()}
                onCancel={() => setEditing(false)}
                maxLength={BODY_MAX}
                label="스터디 매뉴얼"
                placeholder="규칙, 진행 순서, 역할, 피드백 주는 법을 적어요."
              />
              <div className="sticky bottom-3 mt-3 flex items-center gap-2 rounded-lg border border-line bg-raised/95 p-2 shadow-sm backdrop-blur">
                <Button size="sm" onClick={() => void save()}>
                  저장
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
                  그만두기
                </Button>
                <span className="ml-auto pr-1 text-xs text-ink-3">⌘S 저장</span>
              </div>
            </>
          ) : manual?.body.trim() ? (
            <div onDoubleClick={() => start(manual.body)}>
              <Markdown text={manual.body} exists={(x) => ws.model.byId.has(x)} onLink={(t) => ws.openTitle(t)} />
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-line-strong px-4 py-6 text-sm text-ink-2">
              <p>아직 매뉴얼이 없어요.</p>
              <div className="mt-3 flex gap-2">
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
