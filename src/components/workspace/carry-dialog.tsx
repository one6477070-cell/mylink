'use client'

import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { journalId } from '@/lib/dates'
import { carryToTeam, demoCarry } from '@/lib/store/actions'
import { load as loadDemo } from '@/lib/store/demo-store'
import { createSeed } from '@/lib/store/seed'
import { useWs } from './context'
import { Dialog } from './dialog'

/** 이 브라우저의 체험 지도에 옮길 것이 있는지 (팀 모드 메뉴에서 버튼을 보일지) */
export function hasDemoToCarry(): boolean {
  const state = loadDemo()
  if (!state) return false
  const c = demoCarry(state, createSeed())
  return c.notes.length + c.memos.length + c.journals.length > 0
}

/**
 * 체험 지도 → 팀 지도 옮기기. 예시와 다른 것(내가 쓴 노트·메모·선·일지)만 골라 옮긴다.
 * 팀에 같은 개념이 있으면 그 노트로 모이고, 팀 본문이 비어 있을 때만 채운다.
 */
export function CarryDialog({ onClose }: { onClose: () => void }) {
  const ws = useWs()
  const demo = useMemo(() => loadDemo(), [])
  const carry = useMemo(() => (demo ? demoCarry(demo, createSeed()) : null), [demo])
  const [picked, setPicked] = useState<Set<string>>(() => new Set(carry?.notes.map((f) => f.id) ?? []))
  const [withMemos, setWithMemos] = useState(true)
  const [withJournals, setWithJournals] = useState(true)
  const [progress, setProgress] = useState<string | null>(null)

  if (!demo || !carry) {
    return (
      <Dialog title="체험 지도에서 옮기기" onClose={onClose}>
        <p className="text-sm text-ink-2">이 브라우저에 체험 지도가 없어요.</p>
      </Dialog>
    )
  }
  const notes = carry.notes.filter((f) => picked.has(f.id))
  const memos = withMemos ? carry.memos : []
  const kept = new Set([...notes, ...memos].map((f) => f.id))
  const links = carry.links.filter((l) => kept.has(l.a) || kept.has(l.b))
  const journals = withJournals ? carry.journals : []
  const toggle = (id: string) => setPicked((s) => {
    const n = new Set(s)
    if (n.has(id)) n.delete(id)
    else n.add(id)
    return n
  })

  const start = async () => {
    setProgress('0')
    const ok = await ws.run(async () => {
      const r = await carryToTeam(
        ws.store,
        ws.user,
        { notes, memos, links, journals },
        demo.fragments,
        {
          body: (id) => {
            const f = ws.model.byId.get(id)
            return f ? f.body : null
          },
          hasJournal: (date) => ws.model.journalById.has(journalId(date, ws.user.uid)),
        },
        (n, total) => setProgress(`${n} / ${total}`),
      )
      ws.say(`옮겼어요: 개념 ${r.notes}개, 메모 ${r.memos}개, 선 ${r.links}개, 일지 ${r.journals}편`)
    })
    setProgress(null)
    if (ok) onClose()
  }

  return (
    <Dialog title="체험 지도에서 옮기기" onClose={onClose} wide>
      <p className="text-[13px] leading-relaxed text-ink-2">
        이 브라우저의 체험 지도에서 예시와 다른 것만 골랐어요. 내 이름으로 팀 지도에 던지고 이어요. 팀에 같은 개념이 있으면 그 노트로 모이고, 팀 본문이 비어 있을 때만 채워요.
      </p>
      <div className="mt-3 flex items-center gap-2 text-sm">
        <span className="font-semibold text-ink">개념 노트 {notes.length} / {carry.notes.length}</span>
        <button type="button" className="text-[13px] text-accent hover:underline" onClick={() => setPicked(new Set(carry.notes.map((f) => f.id)))}>
          모두 고르기
        </button>
        <button type="button" className="text-[13px] text-ink-2 hover:underline" onClick={() => setPicked(new Set())}>
          모두 빼기
        </button>
      </div>
      <ul className="mt-2 grid max-h-64 gap-x-4 overflow-y-auto rounded-lg border border-line p-2 sm:grid-cols-2">
        {carry.notes.map((f) => (
          <li key={f.id}>
            <label className="flex items-center gap-2 rounded px-1 py-0.5 text-sm text-ink hover:bg-hover">
              <input type="checkbox" checked={picked.has(f.id)} onChange={() => toggle(f.id)} className="size-4 accent-[var(--accent)]" />
              <span className="truncate">{f.text}</span>
            </label>
          </li>
        ))}
      </ul>
      <div className="mt-3 space-y-1 text-sm text-ink">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={withMemos} onChange={(e) => setWithMemos(e.target.checked)} className="size-4 accent-[var(--accent)]" />
          메모 {carry.memos.length}개도 옮기기
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={withJournals} onChange={(e) => setWithJournals(e.target.checked)} className="size-4 accent-[var(--accent)]" />
          내 훈련 일지 {carry.journals.length}편도 옮기기 (그날 팀에 내 일지가 없을 때만)
        </label>
        <p className="text-[13px] text-ink-3">고른 노트 사이의 선 {links.length}개도 같은 관계로 이어요.</p>
      </div>
      <div className="mt-4 flex items-center gap-2">
        {progress ? (
          <p className="text-sm text-ink" role="status">옮기는 중 {progress}</p>
        ) : (
          <>
            <Button onClick={() => void start()} disabled={notes.length + memos.length + journals.length === 0}>
              팀 지도로 옮기기
            </Button>
            <Button variant="ghost" onClick={onClose}>
              그만두기
            </Button>
          </>
        )}
      </div>
    </Dialog>
  )
}
