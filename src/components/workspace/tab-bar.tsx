'use client'

import {
  ArrowLeft,
  ArrowRight,
  Bell,
  BookOpenText,
  CalendarDays,
  FilePlus2,
  FileText,
  Hash,
  LayoutDashboard,
  MessageSquareText,
  Network,
  NotebookPen,
  PanelLeft,
  PanelRight,
  SquareUserRound,
  StickyNote,
  Sun,
  Waypoints,
  X,
  type LucideIcon,
} from 'lucide-react'
import { fragmentLabel } from '@/lib/graph'
import { cn } from '@/lib/utils'
import { useWs, type Tab } from './context'

export function tabTitle(t: Tab, ws: ReturnType<typeof useWs>): { title: string; icon: LucideIcon } {
  if (t.kind === 'graph') return { title: '그래프 뷰', icon: Waypoints }
  if (t.kind === 'today') return { title: '오늘', icon: Sun }
  if (t.kind === 'new') return { title: t.note === 'thought' ? '새 메모' : '새 노트', icon: t.note === 'thought' ? StickyNote : FilePlus2 }
  if (t.kind === 'structure') return { title: '구조 보기', icon: Network }
  if (t.kind === 'calendar') return { title: '캘린더', icon: CalendarDays }
  if (t.kind === 'feedback') return { title: '피드백 보관함', icon: MessageSquareText }
  if (t.kind === 'board') return { title: '이야기거리 판', icon: LayoutDashboard }
  if (t.kind === 'manual') return { title: '스터디 매뉴얼', icon: BookOpenText }
  if (t.kind === 'activity') return { title: '새 소식', icon: Bell }
  if (t.kind === 'tag') return { title: `#${t.tag}`, icon: Hash }
  if (t.kind === 'actor') {
    const name = t.uid === ws.user.uid ? '내' : `${ws.model.people.find((p) => p.uid === t.uid)?.name ?? ''}`
    return { title: `${name} 배우 페이지`, icon: SquareUserRound }
  }
  if (t.kind === 'journal') {
    const who = t.uid === ws.user.uid ? '내 일지' : `${ws.model.people.find((p) => p.uid === t.uid)?.name ?? ''} 일지`
    return { title: `${t.date.slice(5).replace('-', '.')} ${who}`, icon: NotebookPen }
  }
  const f = ws.model.byId.get(t.id)
  return { title: f ? fragmentLabel(f, 24) : '지워진 노트', icon: f?.kind === 'thought' ? StickyNote : FileText }
}

export function TabBar({
  tabs,
  activeKey,
  onActivate,
  onClose,
  leftOpen,
  rightOpen,
  onToggleLeft,
  onToggleRight,
  canBack,
  canForward,
  onBack,
  onForward,
}: {
  tabs: Tab[]
  activeKey: string
  onActivate: (key: string) => void
  onClose: (key: string) => void
  leftOpen: boolean
  rightOpen: boolean
  onToggleLeft: () => void
  onToggleRight: () => void
  canBack: boolean
  canForward: boolean
  onBack: () => void
  onForward: () => void
}) {
  const ws = useWs()
  return (
    <div className="flex h-10 shrink-0 items-end gap-1 border-b border-line bg-app pl-1.5 pr-1.5 max-md:h-12">
      <button
        type="button"
        onClick={onToggleLeft}
        aria-label={leftOpen ? '왼쪽 사이드바 닫기' : '왼쪽 사이드바 열기'}
        aria-pressed={leftOpen}
        title={leftOpen ? '왼쪽 사이드바 닫기' : '왼쪽 사이드바 열기'}
        className="mb-1 flex size-8 shrink-0 items-center justify-center rounded-md text-ink-2 hover:bg-hover hover:text-ink"
      >
        <PanelLeft className="size-[18px]" strokeWidth={1.75} />
      </button>
      <NavButton label="뒤로 (Alt+←)" disabled={!canBack} onClick={onBack} icon={ArrowLeft} />
      <NavButton label="앞으로 (Alt+→)" disabled={!canForward} onClick={onForward} icon={ArrowRight} />
      <div role="tablist" aria-label="열린 탭" className="thin-scroll flex min-w-0 flex-1 items-end gap-0.5 overflow-x-auto">
        {tabs.map((t) => {
          const { title, icon: Icon } = tabTitle(t, ws)
          const active = t.key === activeKey
          return (
            <div
              key={t.key}
              className={cn(
                // 휴대폰에서는 탭을 크게, 고르지 않은 탭도 진한 글씨로 (위쪽 끝이라 흐려 보인다는 제보)
                'group flex h-8 min-w-0 max-w-[13rem] shrink-0 items-center rounded-t-md pl-2.5 pr-1 text-[13px] max-md:h-10 max-md:max-w-[10rem] max-md:text-[14px]',
                active
                  ? 'bg-surface font-medium text-ink shadow-[0_-1px_0_var(--line),1px_0_0_var(--line),-1px_0_0_var(--line)]'
                  : 'text-ink-2 hover:bg-hover max-md:text-ink',
              )}
            >
              <button
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onActivate(t.key)}
                onAuxClick={(e) => {
                  if (e.button === 1 && t.kind !== 'graph') onClose(t.key)
                }}
                className="flex min-w-0 items-center gap-1.5 outline-none"
              >
                <Icon className={cn('size-3.5 shrink-0', active ? 'text-accent' : 'text-ink-2')} strokeWidth={1.75} aria-hidden />
                <span className="truncate">{title}</span>
              </button>
              {t.kind !== 'graph' ? (
                <button
                  type="button"
                  onClick={() => onClose(t.key)}
                  aria-label={`${title} 탭 닫기`}
                  className={cn('ml-1 flex size-5 shrink-0 items-center justify-center rounded text-ink-2 hover:bg-hover hover:text-ink', !active && 'opacity-0 group-hover:opacity-100')}
                >
                  <X className="size-3.5" strokeWidth={1.75} />
                </button>
              ) : (
                <span className="w-1.5" />
              )}
            </div>
          )
        })}
      </div>
      <button
        type="button"
        onClick={onToggleRight}
        aria-label={rightOpen ? '오른쪽 사이드바 닫기' : '오른쪽 사이드바 열기'}
        aria-pressed={rightOpen}
        title={rightOpen ? '오른쪽 사이드바 닫기' : '오른쪽 사이드바 열기'}
        className="mb-1 flex size-8 shrink-0 items-center justify-center rounded-md text-ink-2 hover:bg-hover hover:text-ink"
      >
        <PanelRight className="size-[18px]" strokeWidth={1.75} />
      </button>
    </div>
  )
}

function NavButton({ label, disabled, onClick, icon: Icon }: { label: string; disabled: boolean; onClick: () => void; icon: LucideIcon }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="mb-1 flex size-8 shrink-0 items-center justify-center rounded-md text-ink-2 hover:bg-hover hover:text-ink disabled:pointer-events-none disabled:opacity-30"
    >
      <Icon className="size-[18px]" strokeWidth={1.75} />
    </button>
  )
}
