'use client'

import { ArrowLeft, PanelLeft, PanelRight, Plus } from 'lucide-react'
import { useWs, type Tab } from './context'
import { tabTitle } from './tab-bar'

/**
 * 휴대폰 위쪽 줄 (사용자 결정 2026-12-15): 탭 줄 대신 뒤로 가기와 지금 칸 이름만.
 * 왼쪽 끝은 노트 목록 서랍, 오른쪽은 바로 쓰기(+)와 링크 서랍(노트·일지·그래프일 때)
 */
export function MobileTopBar({
  tab,
  canBack,
  onBack,
  onNotes,
  onLinks,
}: {
  tab: Tab
  canBack: boolean
  onBack: () => void
  onNotes: () => void
  onLinks: () => void
}) {
  const ws = useWs()
  const { title, icon: Icon } = tabTitle(tab, ws)
  const links = tab.kind === 'note' || tab.kind === 'journal' || tab.kind === 'graph'
  const btn = 'flex size-10 shrink-0 items-center justify-center rounded-lg text-ink-2 active:bg-hover'
  return (
    <header className="flex h-12 shrink-0 items-center gap-0.5 border-b border-line bg-app px-1">
      <button type="button" onClick={onNotes} aria-label="노트 목록" className={btn}>
        <PanelLeft className="size-5" strokeWidth={1.75} />
      </button>
      {canBack && (
        <button type="button" onClick={onBack} aria-label="뒤로" className={btn}>
          <ArrowLeft className="size-5" strokeWidth={1.75} />
        </button>
      )}
      <h1 className="flex min-w-0 flex-1 items-center gap-1.5 px-1 text-[15px] font-semibold text-ink">
        <Icon className="size-4 shrink-0 text-ink-2" strokeWidth={1.75} aria-hidden />
        <span className="truncate">{title}</span>
      </h1>
      <button type="button" onClick={() => ws.openCompose()} aria-label="바로 쓰기" className={btn}>
        <Plus className="size-5" strokeWidth={1.75} />
      </button>
      {links && (
        <button type="button" onClick={onLinks} aria-label="링크와 관계" className={btn}>
          <PanelRight className="size-5" strokeWidth={1.75} />
        </button>
      )}
    </header>
  )
}
