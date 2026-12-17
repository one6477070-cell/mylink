'use client'

import {
  Bell,
  CircleUserRound,
  BookOpenText,
  CalendarDays,
  FilePlus2,
  LayoutDashboard,
  Menu,
  MessageSquareText,
  Network,
  NotebookPen,
  Search,
  Settings2,
  SquareUserRound,
  Sun,
  Waypoints,
  type LucideIcon,
} from 'lucide-react'
import { useState } from 'react'
import { todayKey } from '@/lib/dates'
import { cn } from '@/lib/utils'
import { useWs, type TabInput } from './context'
import { AccountPanel, useNewCounts } from './ribbon'

/** 휴대폰 아래 줄에 놓을 수 있는 칸. 순서·숨기기·방식은 내 화면 설정(계정별) */
export const MOBILE_DEFS: { id: string; label: string; icon: LucideIcon }[] = [
  { id: 'today', label: '오늘', icon: Sun },
  { id: 'feedback', label: '피드백', icon: MessageSquareText },
  { id: 'activity', label: '새 소식', icon: Bell },
  { id: 'calendar', label: '캘린더', icon: CalendarDays },
  { id: 'manual', label: '매뉴얼', icon: BookOpenText },
  // 오늘 화면에 일지 쓰기가 있어서 줄에서는 뺐다 (사용자 요청 2026-12-15). 더 보기 안에는 남긴다
  { id: 'journal', label: '오늘 일지', icon: NotebookPen },
  { id: 'board', label: '이야기거리', icon: LayoutDashboard },
  { id: 'graph', label: '그래프', icon: Waypoints },
  { id: 'structure', label: '구조 보기', icon: Network },
  { id: 'actor', label: '배우 페이지', icon: SquareUserRound },
  { id: 'find', label: '찾기', icon: Search },
  { id: 'new-note', label: '새 노트', icon: FilePlus2 },
  { id: 'settings', label: '화면 설정', icon: Settings2 },
]

/** 설정의 순서와 숨김을 적용한 아래 줄 칸. '오늘'은 예전에 순서를 바꾼 사람에게도 맨 앞에 넣는다 */
export function mobileOrder(order: string[], hidden: string[]) {
  const known = MOBILE_DEFS.map((d) => d.id)
  const saved = order.filter((id) => known.includes(id))
  const base = saved.length && !saved.includes('today') ? ['today', ...saved] : saved
  const ids = [...base, ...known.filter((id) => !base.includes(id))]
  return ids.map((id) => MOBILE_DEFS.find((d) => d.id === id)!).map((d) => ({ ...d, hidden: hidden.includes(d.id) }))
}

/** '더 보기' 방식에서 줄에 바로 두는 칸 수 (나머지는 더 보기 안으로) */
export const MORE_FIRST = 4

/**
 * 휴대폰: 왼쪽 아이콘 줄 대신 아래쪽 줄. 기본은 앞 4칸 + '더 보기'(오늘·피드백·새 소식·캘린더),
 * 화면 설정에서 '옆으로 밀기'로 바꾸거나 순서를 바꾸고 숨길 수 있다.
 * 계정 메뉴(이름·가져오기·로그아웃)는 늘 맨 끝 '내 계정'에 있다
 */
export function MobileBar({ activeKind, onNewNote }: { activeKind: string; onNewNote: () => void }) {
  const ws = useWs()
  const n = useNewCounts()
  const [sheet, setSheet] = useState<'more' | 'account' | null>(null)
  const s = ws.settings
  const items = mobileOrder(s.mobileOrder, s.mobileHidden).filter((d) => !d.hidden)
  // 옆으로 밀기 / 4칸 + 더 보기 (화면 설정 → 아래 줄, 기본은 더 보기)
  const scroll = s.mobileStyle === 'scroll'
  const inBar = scroll ? items : items.slice(0, MORE_FIRST)
  const inSheet = scroll ? [] : items.slice(MORE_FIRST)

  const dotOf = (id: string) =>
    id === 'feedback' ? n.feedback : id === 'board' ? n.board : id === 'activity' ? n.total : id === 'manual' ? n.manual : id === 'calendar' ? n.calendar + n.journals : 0
  const activeOf = (id: string) => (id === 'find' || id === 'new-note' || id === 'settings' ? false : activeKind === id)
  const run = (id: string) => {
    setSheet(null)
    const t: Record<string, TabInput> = {
      today: { kind: 'today' },
      graph: { kind: 'graph' },
      journal: { kind: 'journal', date: todayKey(), uid: ws.user.uid },
      feedback: { kind: 'feedback' },
      board: { kind: 'board' },
      activity: { kind: 'activity' },
      calendar: { kind: 'calendar' },
      structure: { kind: 'structure' },
      manual: { kind: 'manual' },
      actor: { kind: 'actor', uid: ws.user.uid },
    }
    if (t[id]) ws.open(t[id])
    else if (id === 'find') ws.openQuick()
    else if (id === 'new-note') onNewNote()
    else if (id === 'settings') ws.openSettings('mobile')
  }
  const sheetDot = inSheet.reduce((a, d) => a + dotOf(d.id), 0)

  return (
    <>
      <nav
        aria-label="바로 가기"
        className={cn(
          'flex h-[calc(3.5rem+var(--safe-bottom))] shrink-0 items-stretch border-t border-line bg-app pb-[var(--safe-bottom)]',
          scroll && 'no-scrollbar snap-x overflow-x-auto overscroll-x-contain',
        )}
      >
        {inBar.map((d) => (
          <BarButton key={d.id} icon={d.icon} label={d.label} active={activeOf(d.id)} dot={dotOf(d.id)} scroll={scroll} onClick={() => run(d.id)} />
        ))}
        {scroll ? (
          <BarButton icon={CircleUserRound} label="내 계정" active={sheet === 'account'} scroll onClick={() => setSheet((v) => (v ? null : 'account'))} />
        ) : (
          <BarButton icon={Menu} label="더 보기" active={sheet === 'more'} dot={sheetDot} onClick={() => setSheet((v) => (v ? null : 'more'))} />
        )}
      </nav>
      {sheet && (
        <>
          <div className="fixed inset-0 z-40 bg-black/20" onPointerDown={() => setSheet(null)} />
          <div role="dialog" aria-label={sheet === 'more' ? '더 보기' : '내 계정'} className="thin-scroll fixed inset-x-0 bottom-0 z-50 max-h-[80dvh] overflow-y-auto rounded-t-2xl border-t border-line bg-raised p-4 pb-[calc(1rem+var(--safe-bottom))] text-sm shadow-xl">
            {inSheet.length > 0 && (
              <div className="mb-4 grid grid-cols-4 gap-1 border-b border-line pb-4">
                {inSheet.map((d) => (
                  <Tile key={d.id} icon={d.icon} label={d.label} dot={dotOf(d.id)} onClick={() => run(d.id)} />
                ))}
              </div>
            )}
            <AccountPanel onDone={() => setSheet(null)} />
          </div>
        </>
      )}
    </>
  )
}

function BarButton({
  icon: Icon,
  label,
  active,
  dot = 0,
  scroll = false,
  onClick,
}: {
  icon: LucideIcon
  label: string
  active: boolean
  dot?: number
  scroll?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      aria-label={dot ? `${label} (새것 ${dot}개)` : label}
      className={cn(
        'relative flex flex-col items-center justify-center gap-0.5 text-[11px]',
        scroll ? 'w-[4.5rem] shrink-0 snap-start' : 'flex-1',
        active ? 'text-accent' : 'text-ink-2',
      )}
    >
      <Icon className="size-5" strokeWidth={1.75} aria-hidden />
      {label}
      {dot > 0 && <span aria-hidden className="absolute left-1/2 top-2 ml-2 size-1.5 rounded-full bg-accent" />}
    </button>
  )
}

function Tile({ icon: Icon, label, dot = 0, onClick }: { icon: LucideIcon; label: string; dot?: number; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="relative flex flex-col items-center gap-1 rounded-lg px-1 py-3 text-[12px] text-ink hover:bg-hover">
      <Icon className="size-5 text-ink-2" strokeWidth={1.75} aria-hidden />
      {label}
      {dot > 0 && (
        <span aria-hidden className="absolute right-3 top-2 min-w-4 rounded-full bg-accent px-1 text-center text-[10px] font-semibold leading-4 text-on-accent">
          {dot > 99 ? '99+' : dot}
        </span>
      )}
    </button>
  )
}
