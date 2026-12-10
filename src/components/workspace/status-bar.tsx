'use client'

import { Cloud, FlaskConical } from 'lucide-react'
import { countText } from '@/lib/keyword'
import { useWs } from './context'

/** 맨 아래 한 줄: 왼쪽은 어디에 저장되는지, 오른쪽은 지금 노트의 숫자 */
export function StatusBar({ noteId, notice }: { noteId: string | null; notice?: string }) {
  const ws = useWs()
  const demo = ws.store.mode === 'demo'
  const note = noteId ? ws.model.byId.get(noteId) : undefined
  const text = note ? (note.kind === 'keyword' ? note.body : note.text) : ''
  const count = note ? countText(text) : null
  const back = note ? (ws.model.backlinks.get(note.id)?.length ?? 0) : 0
  const notes = ws.model.fragments.filter((f) => f.kind === 'keyword').length

  return (
    <footer className="flex h-7 shrink-0 items-center gap-3 border-t border-line bg-app px-3 text-xs text-ink-3">
      <span className="flex min-w-0 items-center gap-1.5" title={notice}>
        {demo ? <FlaskConical className="size-3.5 shrink-0" strokeWidth={1.75} /> : <Cloud className="size-3.5 shrink-0" strokeWidth={1.75} />}
        <span className="truncate">{demo ? (notice ? 'Firebase 연결 전 · 이 브라우저에만 저장돼요' : '체험 모드 · 이 브라우저에만 저장돼요') : `스터디 지도 · ${ws.user.name}`}</span>
      </span>
      <span className="flex-1" />
      {note && count ? (
        <span className="flex shrink-0 gap-3">
          <span>백링크 {back}</span>
          <span className="max-sm:hidden">단어 {count.words}</span>
          <span>글자 {count.chars}</span>
        </span>
      ) : (
        <span className="shrink-0">
          개념 {notes} · 연결 {ws.model.links.length}
        </span>
      )}
    </footer>
  )
}
