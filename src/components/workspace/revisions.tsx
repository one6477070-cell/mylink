'use client'

import { History } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { formatWhen } from '@/lib/misc'
import type { Revision, RevisionTarget } from '@/lib/types'
import { cn } from '@/lib/utils'
import { useWs } from './context'
import { Dialog } from './dialog'
import { Markdown } from './markdown'

/** '고친 기록' 버튼: 누르면 이전 판 목록을 열고, 한 판을 골라 되돌린다 */
export function RevisionsButton({ target, stamp, onRestore }: { target: RevisionTarget; stamp: number; onRestore: (body: string) => Promise<void> }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button size="sm" variant="ghost" onClick={() => setOpen(true)}>
        <History /> 고친 기록
      </Button>
      {open && <RevisionsDialog key={stamp} target={target} onRestore={onRestore} onClose={() => setOpen(false)} />}
    </>
  )
}

function RevisionsDialog({ target, onRestore, onClose }: { target: RevisionTarget; onRestore: (body: string) => Promise<void>; onClose: () => void }) {
  const ws = useWs()
  const { store } = ws
  const [list, setList] = useState<Revision[] | null>(null)
  const [pick, setPick] = useState<string | null>(null)
  const targetKey = target.kind === 'note' ? target.id : 'manual'
  useEffect(() => {
    const t: RevisionTarget = targetKey === 'manual' ? { kind: 'manual' } : { kind: 'note', id: targetKey }
    store.listRevisions(t).then(
      (r) => {
        setList(r)
        setPick(r[0]?.id ?? null)
      },
      () => setList([]),
    )
  }, [store, targetKey])
  const chosen = list?.find((r) => r.id === pick) ?? null

  return (
    <Dialog title="고친 기록" onClose={onClose} wide>
      {list === null ? (
        <p className="text-sm text-ink-3" role="status">불러오는 중…</p>
      ) : list.length === 0 ? (
        <p className="text-sm text-ink-3">아직 고친 기록이 없어요. 누가 본문을 고치면 고치기 전 판이 여기에 남아요.</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-[12rem_1fr]">
          <ul className="space-y-0.5">
            {list.map((r) => (
              <li key={r.id}>
                <button
                  type="button"
                  aria-pressed={r.id === pick}
                  onClick={() => setPick(r.id)}
                  className={cn('w-full rounded-md px-2 py-1.5 text-left text-[13px]', r.id === pick ? 'bg-accent-soft text-accent' : 'text-ink-2 hover:bg-hover')}
                >
                  <span className="block font-medium">{r.by.uid === ws.user.uid ? '나' : r.by.name}</span>
                  <span className="block text-xs opacity-80">{formatWhen(r.at)}</span>
                </button>
              </li>
            ))}
          </ul>
          {chosen && (
            <div className="min-w-0">
              <div className="rounded-lg border border-line bg-surface p-3">
                <Markdown text={chosen.body} exists={(x) => ws.model.byId.has(x)} onLink={() => {}} />
              </div>
              <div className="mt-3 flex items-center gap-2">
                <Button
                  size="sm"
                  onClick={() =>
                    void ws.run(async () => {
                      await onRestore(chosen.body)
                      onClose()
                    }, '이 판으로 되돌렸어요')
                  }
                >
                  이 판으로 되돌리기
                </Button>
                <span className="text-xs text-ink-3">지금 글도 고친 기록에 남아요</span>
              </div>
            </div>
          )}
        </div>
      )}
    </Dialog>
  )
}
