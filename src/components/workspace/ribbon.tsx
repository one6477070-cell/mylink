'use client'

import {
  Bell,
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
import { exportMine } from './export'

/** 왼쪽 끝 아이콘 줄. 아이콘은 한 세트·한 굵기·한 색, 켜진 것만 강조색. 새것이 있으면 작은 점이나 수 */
export function RibbonButton({
  icon: Icon,
  label,
  active = false,
  onClick,
  dot = 0,
  count = false,
}: {
  icon: LucideIcon
  label: string
  active?: boolean
  onClick: () => void
  /** 새것 수. 0이면 표시 없음 */
  dot?: number
  /** 점 대신 수를 보일지 */
  count?: boolean
}) {
  const full = dot ? `${label} (새것 ${dot}개)` : label
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={full}
      aria-pressed={active}
      title={full}
      className={cn(
        'relative flex size-9 items-center justify-center rounded-md outline-offset-1 transition-colors focus-visible:outline-2 focus-visible:outline-ring',
        active ? 'bg-accent-soft text-accent' : 'text-ink-2 hover:bg-hover hover:text-ink',
      )}
    >
      <Icon className="size-[18px]" strokeWidth={1.75} aria-hidden />
      {dot > 0 &&
        (count ? (
          <span aria-hidden className="absolute -right-0.5 -top-0.5 min-w-4 rounded-full bg-accent px-1 text-center text-[10px] font-semibold leading-4 text-white">
            {dot > 99 ? '99+' : dot}
          </span>
        ) : (
          <span aria-hidden className="absolute right-1.5 top-1.5 size-1.5 rounded-full bg-accent" />
        ))}
    </button>
  )
}

/** 칸마다 새것 수 */
export function useNewCounts() {
  const ws = useWs()
  const c = { notes: 0, journals: 0, feedback: 0, board: 0, calendar: 0 }
  for (const i of ws.news) c[i.section] += 1
  return { ...c, total: ws.news.length }
}

export function Ribbon({ activeKind, onNewNote }: { activeKind: string; onNewNote: () => void }) {
  const ws = useWs()
  const n = useNewCounts()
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
      <RibbonButton icon={MessageSquareText} label="피드백 보관함" active={activeKind === 'feedback'} dot={n.feedback} onClick={() => ws.open({ kind: 'feedback' })} />
      <RibbonButton icon={LayoutDashboard} label="이야기거리 판 (발제·담론)" active={activeKind === 'board'} dot={n.board} onClick={() => ws.open({ kind: 'board' })} />
      <div className="my-1 h-px w-6 bg-line" />
      <RibbonButton icon={CalendarDays} label="공유 캘린더" active={activeKind === 'calendar'} dot={n.calendar + n.journals} onClick={() => ws.open({ kind: 'calendar' })} />
      <RibbonButton icon={BookOpenText} label="스터디 매뉴얼" active={activeKind === 'manual'} onClick={() => ws.open({ kind: 'manual' })} />
      <div className="my-1 h-px w-6 bg-line" />
      <RibbonButton icon={Bell} label="새 소식" active={activeKind === 'activity'} dot={n.total} count onClick={() => ws.open({ kind: 'activity' })} />
      <RibbonButton icon={Search} label="찾기 (⌘O)" onClick={ws.openQuick} />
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

/** 아래쪽: 체험 모드 메뉴 또는 내 계정. 휴대폰에서는 '더 보기' 안에 같은 패널이 들어간다 */
function AccountMenu() {
  const ws = useWs()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const demo = ws.store.mode === 'demo'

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
        onClick={() => setOpen((v) => !v)}
      />
      {open && (
        <div className="absolute bottom-0 left-11 z-50 w-72 rounded-lg border border-line bg-raised p-3 text-sm shadow-[0_12px_32px_rgb(40_30_20/0.14)]">
          <AccountPanel onDone={() => setOpen(false)} />
        </div>
      )}
    </div>
  )
}

/** 계정 메뉴 안: 체험 모드(예시 지우기) 또는 내 계정(이름, 스터디원), 가져오기·내려받기, 휴지통, 로그아웃 */
export function AccountPanel({ onDone }: { onDone: () => void }) {
  const ws = useWs()
  const [confirmClear, setConfirmClear] = useState(false)
  const demo = ws.store.mode === 'demo'
  const [carry, setCarry] = useState(false)
  // 팀 모드에서만: 이 브라우저에 옮길 체험 지도가 있는지 (메뉴를 열 때 한 번 본다)
  const [canCarry] = useState(() => !demo && hasDemoToCarry())
  const admin = ws.model.isAdmin(ws.user.uid)

  return (
    <>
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
                onDone()
              }}>
                정말 지우기 (되돌릴 수 없어요)
              </MenuRow>
            ) : (
              <MenuRow onClick={() => setConfirmClear(true)}>예시 지우고 빈 지도로 시작</MenuRow>
            )}
            <MenuRow onClick={() => {
              ws.store.resetDemo?.()
              ws.say('예시 지도로 되돌렸어요')
              onDone()
            }}>
              예시 지도로 되돌리기
            </MenuRow>
          </div>
        </>
      ) : (
        <>
          <p className="font-semibold text-ink">
            {ws.user.name}
            {admin && <span className="ml-1.5 rounded bg-accent-soft px-1.5 text-[11px] font-semibold text-accent">운영진</span>}
          </p>
          <p className="mt-1 text-ink-2">스터디 지도에 로그인했어요.</p>
          <div className="mt-2 flex flex-col gap-1.5">
            <MenuRow onClick={() => { ws.openName(); onDone() }}>이름 바꾸기</MenuRow>
            <MenuRow onClick={() => { ws.openMembers(); onDone() }}>스터디원 {ws.model.members.length}명{admin ? ' · 멤버 관리' : ''}</MenuRow>
          </div>
        </>
      )}
      <div className="mt-3 border-t border-line pt-3">
        <ImportPanel onDone={onDone} />
      </div>
      <div className="mt-3 flex flex-col gap-1.5 border-t border-line pt-3">
        <MenuRow onClick={() => { void exportMine(ws).then(() => ws.say('내 기록을 내려받았어요')); onDone() }}>
          내 기록 내려받기 (.md 묶음)
        </MenuRow>
        {canCarry && (
          <MenuRow onClick={() => setCarry(true)}>
            체험 지도에서 옮기기
          </MenuRow>
        )}
        <MenuRow onClick={() => {
          ws.openTrash()
          onDone()
        }}>
          휴지통
        </MenuRow>
      </div>
      {!demo && (
        <div className="mt-3 border-t border-line pt-2">
          <MenuRow onClick={() => void ws.store.signOut()}>로그아웃</MenuRow>
        </div>
      )}
      {carry && <CarryDialog onClose={() => { setCarry(false); onDone() }} />}
    </>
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
