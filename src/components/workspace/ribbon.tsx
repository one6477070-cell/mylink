'use client'

import {
  BookOpenText,
  CalendarDays,
  CircleUserRound,
  FilePlus2,
  FlaskConical,
  LayoutDashboard,
  MessageSquareText,
  Network,
  NotebookPen,
  Search,
  SquareUserRound,
  Waypoints,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { todayKey } from '@/lib/dates'
import { cn } from '@/lib/utils'
import { useWs } from './context'
import { CarryDialog, hasDemoToCarry } from './carry-dialog'
import { ImportPanel } from './import-panel'

/** 왼쪽 끝 아이콘 줄. 아이콘은 한 세트·한 굵기·한 색, 켜진 것만 강조색 */
export function RibbonButton({
  icon: Icon,
  label,
  active = false,
  onClick,
}: {
  icon: LucideIcon
  label: string
  active?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-pressed={active}
      title={label}
      className={cn(
        'flex size-9 items-center justify-center rounded-md outline-offset-1 transition-colors focus-visible:outline-2 focus-visible:outline-ring',
        active ? 'bg-accent-soft text-accent' : 'text-ink-2 hover:bg-hover hover:text-ink',
      )}
    >
      <Icon className="size-[18px]" strokeWidth={1.75} aria-hidden />
    </button>
  )
}

export function Ribbon({ activeKind, onNewNote }: { activeKind: string; onNewNote: () => void }) {
  const ws = useWs()
  return (
    <nav aria-label="바로 가기" className="flex w-12 shrink-0 flex-col items-center gap-1 border-r border-line bg-app py-2">
      {/* 층위별 묶음: 지식(영구 노트) · 기록 · 운영 */}
      <RibbonButton icon={Waypoints} label="그래프 뷰" active={activeKind === 'graph'} onClick={() => ws.open({ kind: 'graph' })} />
      <RibbonButton icon={Network} label="구조 보기 (시스템별 칸)" active={activeKind === 'structure'} onClick={() => ws.open({ kind: 'structure' })} />
      <div className="my-1 h-px w-6 bg-line" />
      <RibbonButton
        icon={NotebookPen}
        label="오늘 내 훈련 일지"
        active={activeKind === 'journal'}
        onClick={() => ws.open({ kind: 'journal', date: todayKey(), uid: ws.user.uid })}
      />
      <RibbonButton icon={MessageSquareText} label="피드백 보관함" active={activeKind === 'feedback'} onClick={() => ws.open({ kind: 'feedback' })} />
      <RibbonButton icon={LayoutDashboard} label="이야기거리 판 (발제·담론)" active={activeKind === 'board'} onClick={() => ws.open({ kind: 'board' })} />
      <div className="my-1 h-px w-6 bg-line" />
      <RibbonButton icon={CalendarDays} label="공유 캘린더" active={activeKind === 'calendar'} onClick={() => ws.open({ kind: 'calendar' })} />
      <RibbonButton icon={BookOpenText} label="스터디 매뉴얼" active={activeKind === 'manual'} onClick={() => ws.open({ kind: 'manual' })} />
      <div className="my-1 h-px w-6 bg-line" />
      <RibbonButton icon={Search} label="노트 찾기 (⌘O)" onClick={ws.openQuick} />
      <RibbonButton icon={FilePlus2} label="새 노트" onClick={onNewNote} />
      <div className="flex-1" />
      <RibbonButton
        icon={SquareUserRound}
        label="내 배우 페이지"
        active={activeKind === 'actor'}
        onClick={() => ws.open({ kind: 'actor', uid: ws.user.uid })}
      />
      <AccountMenu />
    </nav>
  )
}

/** 아래쪽: 체험 모드 메뉴(예시 지우기, 가져오기) 또는 내 계정(가져오기, 로그아웃) */
function AccountMenu() {
  const ws = useWs()
  const [open, setOpen] = useState(false)
  const [confirmClear, setConfirmClear] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const demo = ws.store.mode === 'demo'
  const [carry, setCarry] = useState(false)
  // 팀 모드에서만: 이 브라우저에 옮길 체험 지도가 있는지 (메뉴를 열 때 한 번 본다)
  const [canCarry, setCanCarry] = useState(false)

  useEffect(() => {
    if (!open) return
    const close = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    window.addEventListener('pointerdown', close)
    return () => window.removeEventListener('pointerdown', close)
  }, [open])

  return (
    <div ref={ref} className="relative">
      <RibbonButton
        icon={demo ? FlaskConical : CircleUserRound}
        label={demo ? '체험 모드 메뉴' : `${ws.user.name} 메뉴`}
        active={open}
        onClick={() => {
          setOpen((v) => !v)
          setConfirmClear(false)
          if (!demo) setCanCarry(hasDemoToCarry())
        }}
      />
      {open && (
        <div className="absolute bottom-0 left-11 z-50 w-72 rounded-lg border border-line bg-raised p-3 text-sm shadow-[0_12px_32px_rgb(40_30_20/0.14)]">
          {demo ? (
            <>
              <p className="font-semibold text-ink">체험 모드</p>
              <p className="mt-1 leading-relaxed text-ink-2">이 브라우저에만 저장돼요. 예시를 지우면 빈 지도에서 바로 내 노트를 쓸 수 있어요.</p>
              <div className="mt-3 flex flex-col gap-1.5">
                {confirmClear ? (
                  <MenuRow danger onClick={() => {
                    ws.store.clearDemo?.()
                    ws.open({ kind: 'graph' })
                    ws.say('예시를 지웠어요. 빈 지도에서 시작해요')
                    setOpen(false)
                  }}>
                    정말 지우기 (되돌릴 수 없어요)
                  </MenuRow>
                ) : (
                  <MenuRow onClick={() => setConfirmClear(true)}>예시 지우고 빈 지도로 시작</MenuRow>
                )}
                <MenuRow onClick={() => {
                  ws.store.resetDemo?.()
                  ws.say('예시 지도로 되돌렸어요')
                  setOpen(false)
                }}>
                  예시 지도로 되돌리기
                </MenuRow>
              </div>
            </>
          ) : (
            <>
              <p className="font-semibold text-ink">{ws.user.name}</p>
              <p className="mt-1 text-ink-2">스터디 지도에 로그인했어요.</p>
            </>
          )}
          <div className="mt-3 border-t border-line pt-3">
            <ImportPanel onDone={() => setOpen(false)} />
          </div>
          <div className="mt-3 flex flex-col gap-1.5 border-t border-line pt-3">
            {!demo && canCarry && (
              <MenuRow onClick={() => {
                setCarry(true)
                setOpen(false)
              }}>
                체험 지도에서 옮기기
              </MenuRow>
            )}
            <MenuRow onClick={() => {
              ws.openTrash()
              setOpen(false)
            }}>
              휴지통
            </MenuRow>
          </div>
          {!demo && (
            <div className="mt-3 border-t border-line pt-2">
              <MenuRow onClick={() => void ws.store.signOut()}>로그아웃</MenuRow>
            </div>
          )}
        </div>
      )}
      {carry && <CarryDialog onClose={() => setCarry(false)} />}
    </div>
  )
}

function MenuRow({ children, onClick, danger = false }: { children: ReactNode; onClick: () => void; danger?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn('w-full rounded-md px-2 py-1.5 text-left hover:bg-hover', danger ? 'font-medium text-danger' : 'text-ink')}
    >
      {children}
    </button>
  )
}
