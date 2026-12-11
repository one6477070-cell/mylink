'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { buildModel } from '@/lib/graph'
import { cleanKeyword, keywordId, keywordKey } from '@/lib/keyword'
import { describeError } from '@/lib/misc'
import { journalId } from '@/lib/dates'
import type { MapStore } from '@/lib/store/types'
import type { MapData, Person } from '@/lib/types'
import { cn } from '@/lib/utils'
import { CalendarView } from './calendar-view'
import { tabKey, WorkspaceContext, type FeedbackPreset, type Tab, type TabInput, type Workspace as WorkspaceValue } from './context'
import { ActorView } from './actor-view'
import { BoardView } from './board-view'
import { FeedbackView } from './feedback-view'
import { ManualView } from './manual-view'
import { GraphView } from './graph-view'
import { JournalView } from './journal-view'
import { LeftSidebar } from './left-sidebar'
import { NewNoteDialog } from './new-note'
import { NoteView } from './note-view'
import { usePrefs } from './prefs'
import { QuickSwitcher } from './quick-switcher'
import { Resizer } from './resizer'
import { Ribbon } from './ribbon'
import { RightSidebar } from './right-sidebar'
import { StatusBar } from './status-bar'
import { StructureView } from './structure-view'
import { TabBar } from './tab-bar'
import { TrashDialog } from './trash-dialog'
import { ActivityView } from './activity-view'
import { NameDialog, WelcomeDialog, isWelcomed } from './welcome'
import { MembersDialog } from './members-dialog'
import { MobileBar } from './mobile-bar'
import { OfflineNotice } from './offline'
import { SECTIONS, newsSince, useSeen, type Section } from './seen'

type Toast = { id: number; text: string; tone: 'info' | 'error'; action?: { label: string; run: () => void } }

const GRAPH_TAB: Tab = { key: 'graph', kind: 'graph' }

function toTab(t: TabInput): Tab {
  const key = tabKey(t)
  if (t.kind === 'note') return { key, kind: 'note', id: t.id }
  if (t.kind === 'journal') return { key, kind: 'journal', date: t.date, uid: t.uid }
  if (t.kind === 'structure') return { key: 'structure', kind: 'structure' }
  if (t.kind === 'calendar') return { key: 'calendar', kind: 'calendar' }
  if (t.kind === 'feedback') return { key: 'feedback', kind: 'feedback', uid: t.uid ?? null }
  if (t.kind === 'board') return { key: 'board', kind: 'board' }
  if (t.kind === 'manual') return { key: 'manual', kind: 'manual' }
  if (t.kind === 'actor') return { key, kind: 'actor', uid: t.uid }
  if (t.kind === 'activity') return { key: 'activity', kind: 'activity' }
  return GRAPH_TAB
}

/** 이 탭을 열면 '봤다'고 적을 칸 */
function sectionsOf(kind: Tab['kind']): Section[] {
  if (kind === 'feedback') return ['feedback']
  if (kind === 'board') return ['board']
  if (kind === 'calendar') return ['calendar', 'journals']
  if (kind === 'activity') return SECTIONS
  return []
}

function toInput(t: Tab): TabInput {
  if (t.kind === 'note') return { kind: 'note', id: t.id }
  if (t.kind === 'journal') return { kind: 'journal', date: t.date, uid: t.uid }
  if (t.kind === 'feedback') return { kind: 'feedback', uid: t.uid }
  if (t.kind === 'actor') return { kind: 'actor', uid: t.uid }
  return { kind: t.kind }
}

function useNarrow(): boolean {
  const [narrow, setNarrow] = useState(() => window.matchMedia('(max-width: 767px)').matches)
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)')
    const on = () => setNarrow(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return narrow
}

/**
 * 공유형 옵시디언 화면: 리본 | 왼쪽 사이드바 | 탭과 본문 | 오른쪽 사이드바, 맨 아래 상태 줄.
 * 사이드바는 여닫고 끌어서 너비를 바꾼다 (이 브라우저에만 기억).
 */
export function Workspace({
  store,
  user,
  data,
  notice,
  onLoadAll,
}: {
  store: MapStore
  user: Person
  data: MapData
  notice?: string
  /** 최근 것만 받은 일지·피드백을 전부 불러오기 (이미 전부면 없음) */
  onLoadAll?: () => void
}) {
  const model = useMemo(() => buildModel(data), [data])
  const [prefs, setPrefs] = usePrefs()
  const narrow = useNarrow()
  const [tabs, setTabs] = useState<Tab[]>([GRAPH_TAB])
  const [activeKey, setActiveKey] = useState('graph')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [highlight, setHighlightState] = useState<{ ids: Set<string>; label: string } | null>(null)
  const [quick, setQuick] = useState(false)
  const [newNote, setNewNote] = useState(false)
  const [toast, setToast] = useState<Toast | null>(null)
  const [feedbackPreset, setFeedbackPreset] = useState<FeedbackPreset | null>(null)
  const { seen, since, mark } = useSeen(user.uid)
  const news = useMemo(() => newsSince(model, user.uid, seen), [model, user.uid, seen])
  // 처음 들어온 사람에게 이름과 첫걸음 안내 (팀 모드, 이 브라우저에서 한 번)
  const [welcome, setWelcome] = useState(() => store.mode === 'team' && !isWelcomed(user.uid))
  const [nameOpen, setNameOpen] = useState(false)
  const [membersOpen, setMembersOpen] = useState(false)

  const active = tabs.find((t) => t.key === activeKey) ?? GRAPH_TAB

  const say = useCallback((text: string, tone: Toast['tone'] = 'info') => setToast({ id: Date.now(), text, tone }), [])
  useEffect(() => {
    if (!toast) return
    const t = window.setTimeout(() => setToast(null), toast.tone === 'error' || toast.action ? 6000 : 2400)
    return () => window.clearTimeout(t)
  }, [toast])

  const run = useCallback(
    async (job: () => Promise<void>, done?: string) => {
      try {
        await job()
        if (done) say(done)
        return true
      } catch (e) {
        say(describeError(e), 'error')
        return false
      }
    },
    [say],
  )

  const remove = useCallback(
    async (job: () => Promise<string>, done: string) => {
      try {
        const trashId = await job()
        setToast({
          id: Date.now(),
          text: done,
          tone: 'info',
          action: trashId
            ? {
                label: '되돌리기',
                run: () => void run(() => store.restoreTrash(user, trashId), '되돌렸어요'),
              }
            : undefined,
        })
        return true
      } catch (e) {
        say(describeError(e), 'error')
        return false
      }
    },
    [run, say, store, user],
  )
  const [trashOpen, setTrashOpen] = useState(false)

  // 뒤로·앞으로: 이 화면 안에서 지나온 탭과 노트 (브라우저 주소는 바꾸지 않는다)
  const history = useRef<{ list: TabInput[]; at: number }>({ list: [{ kind: 'graph' }], at: 0 })
  const [nav, setNav] = useState({ back: false, forward: false })
  const syncNav = () => setNav({ back: history.current.at > 0, forward: history.current.at < history.current.list.length - 1 })
  const record = (input: TabInput) => {
    const h = history.current
    if (tabKey(h.list[h.at]) === tabKey(input)) return
    h.list = [...h.list.slice(0, h.at + 1), input].slice(-100)
    h.at = h.list.length - 1
    syncNav()
  }

  const show = useCallback(
    (input: TabInput, opts?: { newTab?: boolean }) => {
      const tab = toTab(input)
      if (tab.kind === 'note') setSelectedId(tab.id)
      const sections = sectionsOf(tab.kind)
      if (sections.length) mark(sections)
      setTabs((old) => {
        // 이미 열린 탭이면 그 탭으로 (피드백 보관함은 거르는 사람이 바뀔 수 있어 새 값으로)
        if (old.some((t) => t.key === tab.key)) return old.map((t) => (t.key === tab.key ? tab : t))
        const cur = old.find((t) => t.key === activeKey)
        // 노트·일지·배우 페이지는 지금 탭도 그런 탭이면 그 자리에서 바꾼다 (옵시디언처럼)
        const swappable = (k: Tab['kind']) => k === 'note' || k === 'journal' || k === 'actor'
        const replace = !opts?.newTab && cur && swappable(cur.kind) && swappable(tab.kind)
        if (replace) return old.map((t) => (t.key === cur.key ? tab : t))
        return [...old, tab]
      })
      setActiveKey(tab.key)
      if (narrow) setPrefs({ leftOpen: false, rightOpen: false })
    },
    [activeKey, narrow, setPrefs, mark],
  )

  const open = useCallback(
    (input: TabInput, opts?: { newTab?: boolean }) => {
      record(input)
      show(input, opts)
    },
    // record는 ref만 만진다
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [show],
  )

  const step = (d: -1 | 1) => {
    const h = history.current
    const at = h.at + d
    if (at < 0 || at >= h.list.length) return
    h.at = at
    syncNav()
    show(h.list[at])
  }
  const activate = (key: string) => {
    const t = tabs.find((x) => x.key === key)
    if (t) {
      record(toInput(t))
      const sections = sectionsOf(t.kind)
      if (sections.length) mark(sections)
    }
    setActiveKey(key)
  }

  const openTitle = useCallback(
    (title: string) => {
      const label = cleanKeyword(title)
      if (!keywordKey(label)) return
      const id = keywordId(label)
      if (model.byId.has(id)) {
        open({ kind: 'note', id })
        return
      }
      void run(async () => {
        const made = await store.addKeyword(user, label, { asThrower: true })
        open({ kind: 'note', id: made })
      }, '던졌어요')
    },
    [model, open, run, store, user],
  )

  const closeTab = (key: string) => {
    if (key === 'graph') return
    const i = tabs.findIndex((t) => t.key === key)
    const next = tabs.filter((t) => t.key !== key)
    setTabs(next)
    if (key === activeKey) setActiveKey((next[i - 1] ?? next[0] ?? GRAPH_TAB).key)
  }

  const stepRef = useRef(step)
  useEffect(() => {
    stepRef.current = step
  })

  // ⌘O·⌘K 노트 찾기, ⌘W 탭 닫기는 브라우저와 겹치므로 쓰지 않는다
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && (e.key === 'o' || e.key === 'k')) {
        e.preventDefault()
        setQuick(true)
        return
      }
      const typing = e.target instanceof HTMLElement && e.target.closest('input, textarea, [contenteditable]')
      if (typing) return
      // Alt+←/→ 또는 ⌘[ ⌘] : 뒤로·앞으로
      if ((e.altKey && e.key === 'ArrowLeft') || ((e.metaKey || e.ctrlKey) && e.key === '[')) {
        e.preventDefault()
        stepRef.current(-1)
      } else if ((e.altKey && e.key === 'ArrowRight') || ((e.metaKey || e.ctrlKey) && e.key === ']')) {
        e.preventDefault()
        stepRef.current(1)
      }
    }
    // 마우스 옆 버튼(뒤로·앞으로)
    const onMouse = (e: MouseEvent) => {
      if (e.button === 3 || e.button === 4) {
        e.preventDefault()
        stepRef.current(e.button === 3 ? -1 : 1)
      }
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('mouseup', onMouse)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('mouseup', onMouse)
    }
  }, [])

  const ws: WorkspaceValue = {
    store,
    user,
    model,
    selectedId,
    select: setSelectedId,
    open,
    openTitle,
    run,
    say,
    remove,
    openTrash: () => setTrashOpen(true),
    filters: prefs.filters,
    setFilters: (filters) => setPrefs({ filters }),
    highlight: highlight?.ids ?? null,
    setHighlight: setHighlightState,
    openQuick: () => setQuick(true),
    composeFeedback: (preset) => {
      setFeedbackPreset(preset)
      open({ kind: 'feedback', uid: null })
    },
    feedbackPreset,
    loadAll: onLoadAll ?? null,
    news,
    since,
    openName: () => setNameOpen(true),
    openMembers: () => setMembersOpen(true),
  }

  // 사이드바가 따라가는 노트: 열린 노트 탭, 그래프에서는 고른 노트
  const currentId = active.kind === 'note' ? active.id : active.kind === 'graph' ? selectedId : null
  const journal = active.kind === 'journal' ? (model.journalById.get(journalId(active.date, active.uid)) ?? null) : null

  const left = (
    <LeftSidebar
      currentId={currentId}
      localOpen={prefs.localOpen}
      localDepth={prefs.localDepth}
      onLocalOpen={(localOpen) => setPrefs({ localOpen })}
      onLocalDepth={(localDepth) => setPrefs({ localDepth })}
    />
  )
  const right = <RightSidebar noteId={currentId} journal={journal} />

  return (
    <WorkspaceContext.Provider value={ws}>
      <div className="flex h-dvh flex-col overflow-hidden bg-app text-ink">
        <div className="flex min-h-0 flex-1">
          {!narrow && <Ribbon activeKind={active.kind} onNewNote={() => setNewNote(true)} />}

          {!narrow && prefs.leftOpen && (
            <>
              <aside aria-label="노트 목록" className="shrink-0 overflow-hidden border-r border-line" style={{ width: prefs.leftWidth }}>
                {left}
              </aside>
              <Resizer side="left" width={prefs.leftWidth} defaultWidth={260} onWidth={(leftWidth) => setPrefs({ leftWidth })} className="-ml-1" />
            </>
          )}

          <main className="flex min-w-0 flex-1 flex-col">
            <TabBar
              tabs={tabs}
              activeKey={active.key}
              onActivate={activate}
              canBack={nav.back}
              canForward={nav.forward}
              onBack={() => step(-1)}
              onForward={() => step(1)}
              onClose={closeTab}
              leftOpen={prefs.leftOpen}
              rightOpen={prefs.rightOpen}
              onToggleLeft={() => setPrefs({ leftOpen: !prefs.leftOpen, ...(narrow ? { rightOpen: false } : {}) })}
              onToggleRight={() => setPrefs({ rightOpen: !prefs.rightOpen, ...(narrow ? { leftOpen: false } : {}) })}
            />
            <div className="relative min-h-0 flex-1 bg-surface">
              {/* 그래프는 탭을 옮겨도 위치를 지키도록 숨기기만 한다 */}
              <div className={cn('absolute inset-0', active.kind !== 'graph' && 'invisible')} aria-hidden={active.kind !== 'graph'}>
                <GraphView highlightLabel={highlight?.label ?? null} />
              </div>
              {active.kind === 'note' && <div className="absolute inset-0"><NoteView id={active.id} /></div>}
              {active.kind === 'structure' && <div className="absolute inset-0"><StructureView /></div>}
              {active.kind === 'calendar' && <div className="absolute inset-0"><CalendarView /></div>}
              {active.kind === 'journal' && <div className="absolute inset-0"><JournalView date={active.date} uid={active.uid} /></div>}
              {active.kind === 'feedback' && <div className="absolute inset-0"><FeedbackView uid={active.uid} /></div>}
              {active.kind === 'board' && <div className="absolute inset-0"><BoardView /></div>}
              {active.kind === 'manual' && <div className="absolute inset-0"><ManualView /></div>}
              {active.kind === 'actor' && <div className="absolute inset-0"><ActorView key={active.uid} uid={active.uid} /></div>}
              {active.kind === 'activity' && <div className="absolute inset-0"><ActivityView /></div>}
            </div>
          </main>

          {!narrow && prefs.rightOpen && (
            <>
              <Resizer side="right" width={prefs.rightWidth} defaultWidth={300} onWidth={(rightWidth) => setPrefs({ rightWidth })} className="-mr-1" />
              <aside aria-label="링크와 관계" className="shrink-0 overflow-hidden border-l border-line bg-surface" style={{ width: prefs.rightWidth }}>
                {right}
              </aside>
            </>
          )}
        </div>
        <OfflineNotice team={store.mode === 'team'} />
        {narrow ? <MobileBar activeKind={active.kind} onNewNote={() => setNewNote(true)} /> : <StatusBar noteId={currentId} notice={notice} />}

        {/* 휴대폰: 사이드바는 위로 덮는 서랍 */}
        {narrow && (prefs.leftOpen || prefs.rightOpen) && (
          <div className="fixed inset-0 z-40 bg-black/20" onPointerDown={() => setPrefs({ leftOpen: false, rightOpen: false })} />
        )}
        {narrow && prefs.leftOpen && (
          <aside aria-label="노트 목록" className="fixed inset-y-0 left-0 z-50 w-[min(20rem,86vw)] border-r border-line shadow-xl">
            {left}
          </aside>
        )}
        {narrow && prefs.rightOpen && (
          <aside aria-label="링크와 관계" className="fixed inset-y-0 right-0 z-50 w-[min(21rem,88vw)] border-l border-line bg-surface shadow-xl">
            {right}
          </aside>
        )}

        {quick && <QuickSwitcher onClose={() => setQuick(false)} />}
        {newNote && <NewNoteDialog onClose={() => setNewNote(false)} />}
        {trashOpen && <TrashDialog onClose={() => setTrashOpen(false)} />}
        {welcome && <WelcomeDialog onClose={() => setWelcome(false)} />}
        {nameOpen && <NameDialog onClose={() => setNameOpen(false)} />}
        {membersOpen && <MembersDialog onClose={() => setMembersOpen(false)} />}

        {toast && (
          <div
            key={toast.id}
            role={toast.tone === 'error' ? 'alert' : 'status'}
            className={cn(
              'fixed bottom-16 left-1/2 z-[70] max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-lg border bg-raised px-4 py-2 text-sm shadow-[0_8px_24px_rgb(40_30_20/0.14)]',
              toast.tone === 'error' ? 'border-danger/50 text-danger' : 'border-line text-ink',
            )}
          >
            {toast.text}
            {toast.action && (
              <button
                type="button"
                onClick={() => {
                  toast.action?.run()
                  setToast(null)
                }}
                className="ml-3 font-semibold text-accent hover:underline"
              >
                {toast.action.label}
              </button>
            )}
          </div>
        )}
      </div>
    </WorkspaceContext.Provider>
  )
}
