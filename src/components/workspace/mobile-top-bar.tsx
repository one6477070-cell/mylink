'use client'

import { ArrowLeft, ArrowRight, PanelLeft, PanelRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useWs, type Tab } from './context'
import { tabTitle } from './tab-bar'

/**
 * 휴대폰 위쪽 줄 (사용자 결정 2026-12-15): 탭 줄 대신 뒤로·앞으로와 지금 칸 이름만.
 * 왼쪽 끝은 노트 목록 서랍, 오른쪽은 링크 서랍(노트·일지·그래프일 때).
 * 바로 쓰기(+)는 '오늘' 화면이 맡아서 뺐다 (사용자 요청 2026-12-15)
 */
export function MobileTopBar({
  tab,
  canBack,
  canForward,
  onBack,
  onForward,
  onNotes,
  onLinks,
}: {
  tab: Tab
  canBack: boolean
  canForward: boolean
  onBack: () => void
  onForward: () => void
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
      {/* 뒤로·앞으로는 늘 두고, 갈 곳이 없으면 흐리게 (사용자 요청 2026-12-15) */}
      <button type="button" onClick={onBack} disabled={!canBack} aria-label="뒤로" className={cn(btn, 'disabled:opacity-35')}>
        <ArrowLeft className="size-5" strokeWidth={1.75} />
      </button>
      <button type="button" onClick={onForward} disabled={!canForward} aria-label="앞으로" className={cn(btn, '-ml-1 disabled:opacity-35')}>
        <ArrowRight className="size-5" strokeWidth={1.75} />
      </button>
      <h1 className="flex min-w-0 flex-1 items-center gap-1.5 px-1 text-[15px] font-semibold text-ink">
        <Icon className="size-4 shrink-0 text-ink-2" strokeWidth={1.75} aria-hidden />
        <span className="truncate">{title}</span>
      </h1>
      {links && (
        <button type="button" onClick={onLinks} aria-label="링크와 관계" className={btn}>
          <PanelRight className="size-5" strokeWidth={1.75} />
        </button>
      )}
    </header>
  )
}
