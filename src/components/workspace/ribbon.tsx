'use client'

import {
  Bell,
  Command,
  BookOpenText,
  CalendarDays,
  CircleUserRound,
  FilePlus2,
  FlaskConical,
  LayoutDashboard,
  MessageSquareText,
  Network,
  Sun,
  Search,
  Settings2,
  SquareUserRound,
  Waypoints,
  type LucideIcon,
} from 'lucide-react'
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { formatCombo } from '@/lib/hotkeys'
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
          <span aria-hidden className="absolute -right-0.5 -top-0.5 min-w-4 rounded-full bg-accent px-1 text-center text-[10px] font-semibold leading-4 text-on-accent">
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
  const c = { notes: 0, journals: 0, feedback: 0, board: 0, calendar: 0, manual: 0, updates: 0 }
  for (const i of ws.news) c[i.section] += 1
  return { ...c, total: ws.news.length }
}

/** 아이콘 줄에 놓이는 것. 순서를 바꾸고 숨길 수 있다 (내 화면 설정, 계정별). 묶음은 네 층위 순서 */
export const RIBBON_DEFS: { id: string; label: string; icon: LucideIcon; group: 'knowledge' | 'record' | 'ops' | 'tools' }[] = [
  { id: 'graph', label: '그래프 뷰', icon: Waypoints, group: 'knowledge' },
  { id: 'structure', label: '구조 보기 (시스템별 칸)', icon: Network, group: 'knowledge' },
  // 컴퓨터에도 '오늘' 칸 (사용자 요청 2026-12-15). 일지는 '오늘'에서 쓴다. 예전 '오늘 내 훈련 일지' 자리를 이어받는다
  { id: 'today', label: '오늘', icon: Sun, group: 'record' },
  { id: 'feedback', label: '피드백 보관함', icon: MessageSquareText, group: 'record' },
  { id: 'board', label: '이야기거리 판 (발제·담론)', icon: LayoutDashboard, group: 'record' },
  { id: 'calendar', label: '공유 캘린더', icon: CalendarDays, group: 'ops' },
  { id: 'manual', label: '스터디 매뉴얼', icon: BookOpenText, group: 'ops' },
  { id: 'activity', label: '새 소식', icon: Bell, group: 'tools' },
  { id: 'find', label: '찾기', icon: Search, group: 'tools' },
  { id: 'new-note', label: '새 노트', icon: FilePlus2, group: 'tools' },
  { id: 'palette', label: '명령 찾기', icon: Command, group: 'tools' },
  { id: 'actor', label: '내 배우 페이지', icon: SquareUserRound, group: 'tools' },
]

/** 설정의 순서와 숨김을 적용한 아이콘 줄 */
export function ribbonOrder(order: string[], hidden: string[]) {
  const known = RIBBON_DEFS.map((d) => d.id)
  order = order.map((id) => (id === 'journal' ? 'today' : id))
  hidden = hidden.map((id) => (id === 'journal' ? 'today' : id))
  const ids = [...order.filter((id) => known.includes(id)), ...known.filter((id) => !order.includes(id))]
  return ids.map((id) => RIBBON_DEFS.find((d) => d.id === id)!).map((d) => ({ ...d, hidden: hidden.includes(d.id) }))
}

/** 기본으로 숨겨 두는 것 (명령 찾기는 단축키로 충분해서) */
export const RIBBON_DEFAULT_HIDDEN = ['palette']

export function Ribbon({ activeKind, onNewNote }: { activeKind: string; onNewNote: () => void }) {
  const ws = useWs()
  const n = useNewCounts()
  const s = ws.settings
  const hidden = s.ribbonOrder.length || s.ribbonHidden.length ? s.ribbonHidden : RIBBON_DEFAULT_HIDDEN
  const items = ribbonOrder(s.ribbonOrder, hidden).filter((d) => !d.hidden)
  const findKey = formatCombo(ws.hotkey('find'))
  const paletteKey = formatCombo(ws.hotkey('palette'))

  const props = (id: string): { active?: boolean; dot?: number; count?: boolean; onClick: () => void; label?: string } => {
    switch (id) {
      case 'graph': return { active: activeKind === 'graph', onClick: () => ws.open({ kind: 'graph' }) }
      case 'structure': return { active: activeKind === 'structure', onClick: () => ws.open({ kind: 'structure' }) }
      case 'today': return { active: activeKind === 'today', onClick: () => ws.open({ kind: 'today' }) }
      case 'feedback': return { active: activeKind === 'feedback', dot: n.feedback, onClick: () => ws.open({ kind: 'feedback' }) }
      case 'board': return { active: activeKind === 'board', dot: n.board, onClick: () => ws.open({ kind: 'board' }) }
      case 'calendar': return { active: activeKind === 'calendar', dot: n.calendar + n.journals, onClick: () => ws.open({ kind: 'calendar' }) }
      case 'manual': return { active: activeKind === 'manual', dot: n.manual, onClick: () => ws.open({ kind: 'manual' }) }
      case 'activity': return { active: activeKind === 'activity', dot: n.total, count: true, onClick: () => ws.open({ kind: 'activity' }) }
      case 'find': return { label: findKey ? `찾기 (${findKey})` : '찾기', onClick: ws.openQuick }
      case 'new-note': return { onClick: onNewNote }
      case 'palette': return { label: paletteKey ? `명령 찾기 (${paletteKey})` : '명령 찾기', onClick: ws.openPalette }
      case 'actor': return { active: activeKind === 'actor', onClick: () => ws.open({ kind: 'actor', uid: ws.user.uid }) }
      default: return { onClick: () => {} }
    }
  }

  return (
    <nav aria-label="바로 가기" className="thin-scroll flex w-12 shrink-0 flex-col items-center gap-1 overflow-y-auto border-r border-line bg-app py-2">
      {/* 층위별 묶음: 지식(영구 노트) · 기록 · 운영 · 도구. 묶음이 바뀌는 곳에 가는 줄 */}
      {items.map((d, i) => {
        const p = props(d.id)
        return (
          <Fragment key={d.id}>
            {i > 0 && items[i - 1].group !== d.group && <div className="my-1 h-px w-6 shrink-0 bg-line" />}
            <RibbonButton icon={d.icon} label={p.label ?? d.label} active={p.active} dot={p.dot} count={p.count} onClick={p.onClick} />
          </Fragment>
        )
      })}
      <div className="flex-1" />
      <RibbonButton icon={Settings2} label="화면 설정" onClick={() => ws.openSettings()} />
      <AccountMenu />
    </nav>
  )
}

/** 아래쪽: 체험 모드 메뉴 또는 내 계정. 휴대폰에서는 '더 보기' 안에 같은 패널이 들어간다 */
function AccountMenu() {
  const ws = useWs()
  // 열린 자리(버튼 기준). 아이콘 줄은 길면 세로로 밀리는 칸이라 그 안에 띄우면 오른쪽이 잘려 아무것도 안 보인다.
  // 그래서 메뉴는 body에 그리고 버튼 위치에 맞춰 띄운다
  const [pos, setPos] = useState<{ left: number; bottom: number } | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const demo = ws.store.mode === 'demo'
  const open = pos !== null

  useEffect(() => {
    if (!open) return
    const close = (e: PointerEvent) => {
      const t = e.target as Node
      if (!ref.current?.contains(t) && !panel.current?.contains(t)) setPos(null)
    }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setPos(null) }
    const shut = () => setPos(null)
    window.addEventListener('pointerdown', close)
    window.addEventListener('keydown', esc)
    window.addEventListener('resize', shut)
    return () => {
      window.removeEventListener('pointerdown', close)
      window.removeEventListener('keydown', esc)
      window.removeEventListener('resize', shut)
    }
  }, [open])

  const toggle = () => {
    if (open) return setPos(null)
    const r = ref.current?.getBoundingClientRect()
    if (!r) return
    setPos({ left: r.right + 4, bottom: Math.max(8, window.innerHeight - r.bottom) })
  }

  return (
    <div ref={ref} className="relative">
      <RibbonButton
        icon={demo ? FlaskConical : CircleUserRound}
        label={demo ? '체험 모드 메뉴' : `${ws.user.name} 메뉴`}
        active={open}
        onClick={toggle}
      />
      {pos &&
        createPortal(
          <div
            ref={panel}
            role="dialog"
            aria-label={demo ? '체험 모드 메뉴' : '내 계정 메뉴'}
            style={{ left: pos.left, bottom: pos.bottom }}
            className="thin-scroll fixed z-50 max-h-[calc(100dvh-16px)] w-72 overflow-y-auto rounded-lg border border-line bg-raised p-3 text-sm shadow-[0_12px_32px_rgb(var(--shadow)/0.14)]"
          >
            <AccountPanel onDone={() => setPos(null)} />
          </div>,
          document.body,
        )}
    </div>
  )
}

/** 계정 메뉴 안: 체험 모드(예시 지우기) 또는 내 계정(이름, 스터디원), 가져오기·내려받기, 휴지통, 로그아웃 */
export function AccountPanel({ onDone }: { onDone: () => void }) {
  const ws = useWs()
  const [confirmClear, setConfirmClear] = useState(false)
  // 로그아웃은 메뉴 맨 아래라 잘못 누르기 쉽다: 한 번 더 묻는다
  const [confirmOut, setConfirmOut] = useState(false)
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
          {confirmOut ? (
            <div role="alertdialog" aria-label="로그아웃 확인" className="rounded-md bg-hover p-2.5">
              <p className="font-medium text-ink">정말 로그아웃할까요?</p>
              <p className="mt-0.5 text-ink-2">다시 들어오려면 구글 로그인을 한 번 더 해야 해요. 쓴 글은 그대로 남아 있어요.</p>
              <div className="mt-2 flex gap-1.5">
                <button type="button" onClick={() => void ws.store.signOut()} className="rounded-md bg-danger px-2.5 py-1.5 font-medium text-on-accent">
                  로그아웃
                </button>
                <button type="button" autoFocus onClick={() => setConfirmOut(false)} className="rounded-md border border-line px-2.5 py-1.5 text-ink hover:bg-raised">
                  그만두기
                </button>
              </div>
            </div>
          ) : (
            <MenuRow onClick={() => setConfirmOut(true)}>로그아웃</MenuRow>
          )}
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
