'use client'

import {
  Bell,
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
  Waypoints,
  type LucideIcon,
} from 'lucide-react'
import { useState } from 'react'
import { todayKey } from '@/lib/dates'
import { cn } from '@/lib/utils'
import { useWs, type TabInput } from './context'
import { AccountPanel, useNewCounts } from './ribbon'

/**
 * 휴대폰: 왼쪽 아이콘 줄 대신 아래쪽 탭 줄. 훈련 직후 연습실에서 가장 자주 쓰는
 * 오늘 일지와 피드백을 엄지 가까이에 둔다. 나머지는 '더 보기'
 */
export function MobileBar({ activeKind, onNewNote }: { activeKind: string; onNewNote: () => void }) {
  const ws = useWs()
  const n = useNewCounts()
  const [more, setMore] = useState(false)
  const go = (t: TabInput) => {
    setMore(false)
    ws.open(t)
  }
  return (
    <>
      <nav aria-label="바로 가기" className="flex h-[calc(3.5rem+env(safe-area-inset-bottom))] shrink-0 items-stretch border-t border-line bg-app pb-[env(safe-area-inset-bottom)]">
        <BarButton icon={Waypoints} label="그래프" active={activeKind === 'graph'} onClick={() => go({ kind: 'graph' })} />
        <BarButton icon={NotebookPen} label="오늘 일지" active={activeKind === 'journal'} onClick={() => go({ kind: 'journal', date: todayKey(), uid: ws.user.uid })} />
        <BarButton icon={MessageSquareText} label="피드백" active={activeKind === 'feedback'} dot={n.feedback} onClick={() => go({ kind: 'feedback' })} />
        <BarButton icon={LayoutDashboard} label="이야기거리" active={activeKind === 'board'} dot={n.board} onClick={() => go({ kind: 'board' })} />
        <BarButton icon={Menu} label="더 보기" active={more} dot={n.total - n.feedback - n.board} onClick={() => setMore((v) => !v)} />
      </nav>
      {more && (
        <>
          <div className="fixed inset-0 z-40 bg-black/20" onPointerDown={() => setMore(false)} />
          <div role="dialog" aria-label="더 보기" className="thin-scroll fixed inset-x-0 bottom-0 z-50 max-h-[80dvh] overflow-y-auto rounded-t-2xl border-t border-line bg-raised p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] text-sm shadow-xl">
            <div className="grid grid-cols-4 gap-1">
              <Tile icon={Bell} label="새 소식" dot={n.total} onClick={() => go({ kind: 'activity' })} />
              <Tile icon={CalendarDays} label="캘린더" dot={n.calendar + n.journals} onClick={() => go({ kind: 'calendar' })} />
              <Tile icon={Network} label="구조 보기" onClick={() => go({ kind: 'structure' })} />
              <Tile icon={BookOpenText} label="매뉴얼" onClick={() => go({ kind: 'manual' })} />
              <Tile icon={SquareUserRound} label="배우 페이지" onClick={() => go({ kind: 'actor', uid: ws.user.uid })} />
              <Tile icon={Search} label="찾기" onClick={() => { setMore(false); ws.openQuick() }} />
              <Tile icon={FilePlus2} label="새 노트" onClick={() => { setMore(false); onNewNote() }} />
              <Tile icon={Settings2} label="화면 설정" onClick={() => { setMore(false); ws.openSettings() }} />
            </div>
            <div className="mt-4 border-t border-line pt-4">
              <AccountPanel onDone={() => setMore(false)} />
            </div>
          </div>
        </>
      )}
    </>
  )
}

function BarButton({ icon: Icon, label, active, dot = 0, onClick }: { icon: LucideIcon; label: string; active: boolean; dot?: number; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      aria-label={dot ? `${label} (새것 ${dot}개)` : label}
      className={cn('relative flex flex-1 flex-col items-center justify-center gap-0.5 text-[11px]', active ? 'text-accent' : 'text-ink-2')}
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
