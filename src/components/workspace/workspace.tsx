'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { buildModel } from '@/lib/graph'
import { cleanKeyword, keywordKey } from '@/lib/keyword'
import { describeError } from '@/lib/misc'
import { journalId, todayKey } from '@/lib/dates'
import { comboFromEvent } from '@/lib/hotkeys'
import { withRecent } from '@/lib/settings'
import {
  Bell,
  BookOpenText,
  CalendarDays,
  Command as CommandIcon,
  FilePlus2,
  Keyboard,
  LayoutDashboard,
  MessageSquareText,
  Moon,
  MoveHorizontal,
  Network,
  NotebookPen,
  PanelLeft,
  PanelRight,
  Pin,
  Search,
  Settings2,
  SquareUserRound,
  Sun,
  Undo2,
  Redo2,
  Waypoints,
  X,
} from 'lucide-react'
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
import { NewNoteView } from './new-note'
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
import { TagView } from './tag-view'
import { NameDialog, WelcomeDialog, isWelcomed } from './welcome'
import { MembersDialog } from './members-dialog'
import { MobileBar } from './mobile-bar'
import { OfflineNotice } from './offline'
import { SECTIONS, lastSeenManual, newsSince, rememberManual, useSeen, type Section } from './seen'
import { useAccountSettings, useApplySettings } from './settings-hook'
import { SettingsDialog } from './settings-dialog'
import { CommandPalette } from './command-palette'
import { hotkeyMap, hotkeyOf, type Command } from './commands'
import { LinkPreview } from './link-preview'
import type { SettingsTab } from './context'
import { MobileTopBar } from './mobile-top-bar'
import { TodayView } from './today-view'

type Toast = { id: number; text: string; tone: 'info' | 'error'; action?: { label: string; run: () => void } }

const GRAPH_TAB: Tab = { key: 'graph', kind: 'graph' }
const TODAY_TAB: Tab = { key: 'today', kind: 'today' }

function toTab(t: TabInput): Tab {
  const key = tabKey(t)
  if (t.kind === 'note') return { key, kind: 'note', id: t.id, edit: t.edit }
  if (t.kind === 'new') return { key: 'new', kind: 'new', note: t.note ?? 'keyword', n: t.n ?? Date.now() }
  if (t.kind === 'journal') return { key, kind: 'journal', date: t.date, uid: t.uid }
  if (t.kind === 'structure') return { key: 'structure', kind: 'structure' }
  if (t.kind === 'calendar') return { key: 'calendar', kind: 'calendar', date: t.date }
  if (t.kind === 'feedback') return { key: 'feedback', kind: 'feedback', uid: t.uid ?? null }
  if (t.kind === 'board') return { key: 'board', kind: 'board' }
  if (t.kind === 'manual') return { key: 'manual', kind: 'manual', jump: t.jump }
  if (t.kind === 'actor') return { key, kind: 'actor', uid: t.uid }
  if (t.kind === 'activity') return { key: 'activity', kind: 'activity' }
  if (t.kind === 'tag') return { key, kind: 'tag', tag: t.tag }
  if (t.kind === 'today') return TODAY_TAB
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
  if (t.kind === 'tag') return { kind: 'tag', tag: t.tag }
  if (t.kind === 'new') return { kind: 'new', note: t.note, n: t.n }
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
  const { settings, update: updateSettings } = useAccountSettings(store, user)
  const dark = useApplySettings(settings, prefs.deviceFontSize)
  // 처음 열 화면: 지난번 그대로(이 기기에 기억한 탭) / 그래프 / 오늘 내 일지
  const [start] = useState(() => {
    // 휴대폰은 늘 '오늘'부터 (사용자 결정 2026-12-15)
    if (narrow) return { tabs: [GRAPH_TAB, TODAY_TAB], active: 'today' }
    // 'journal'은 예전 이름 그대로 두고 이제 '오늘'을 연다 (사용자 요청 2026-12-15: 컴퓨터에도 오늘 칸)
    if (settings.home === 'journal') return { tabs: [GRAPH_TAB, TODAY_TAB], active: 'today' }
    if (settings.home === 'graph') return { tabs: [GRAPH_TAB], active: 'graph' }
    const restored = prefs.tabs
      .filter((t) => t.kind !== 'graph' && t.kind !== 'new' && (t.kind !== 'note' || model.byId.has(t.id)))
      .map(toTab)
    const list = [GRAPH_TAB, ...restored.filter((t, i) => restored.findIndex((x) => x.key === t.key) === i)]
    const active = list[prefs.activeTab + 1]?.key ?? 'graph'
    return { tabs: list, active }
  })
  const [tabs, setTabs] = useState<Tab[]>(start.tabs)
  const [activeKey, setActiveKey] = useState(start.active)
  // 열어 둔 탭을 이 기기에 기억한다 (다음에 '지난번 그대로' 열려고)
  useEffect(() => {
    const rest = tabs.filter((t) => t.kind !== 'graph' && t.kind !== 'new')
    setPrefs({ tabs: rest.map(toInput), activeTab: rest.findIndex((t) => t.key === activeKey) })
  }, [tabs, activeKey, setPrefs])
  const [palette, setPalette] = useState(false)
  const [settingsTab, setSettingsTab] = useState<SettingsTab | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [highlight, setHighlightState] = useState<{ ids: Set<string>; label: string } | null>(null)
  const [quick, setQuick] = useState(false)
  const [toast, setToast] = useState<Toast | null>(null)
  const [feedbackPreset, setFeedbackPreset] = useState<FeedbackPreset | null>(null)
  const { seen, since, mark } = useSeen(user.uid)
  // 아이콘 점·'새' 수는 남이 한 것만 (내가 고친 매뉴얼은 새 소식 목록에만)
  const news = useMemo(() => newsSince(model, user.uid, seen).filter((i) => i.who.uid !== user.uid), [model, user.uid, seen])
  // 매뉴얼을 처음 받은 때의 글을 기준으로 둔다 (그 뒤 남이 고치면 '바뀐 곳'을 견줄 수 있게)
  const manualBody = model.manual?.body
  useEffect(() => {
    if (manualBody !== undefined && lastSeenManual(user.uid) === null) rememberManual(user.uid, manualBody)
  }, [user.uid, manualBody])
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
  const history = useRef<{ list: TabInput[]; at: number }>(
    start.active === 'graph'
      ? { list: [{ kind: 'graph' }], at: 0 }
      : { list: [{ kind: 'graph' }, toInput(start.tabs.find((t) => t.key === start.active) ?? GRAPH_TAB)], at: 1 },
  )
  const [nav, setNav] = useState({ back: false, forward: false })
  const syncNav = () => setNav({ back: history.current.at > 0, forward: history.current.at < history.current.list.length - 1 })
  const record = (input: TabInput) => {
    const h = history.current
    if (tabKey(h.list[h.at]) === tabKey(input)) return
    // 새 노트 쓰기 화면은 만든 노트로 바뀌면 기록에서도 그 노트로 바꾼다 (뒤로 가면 빈 쓰기 화면이 나오지 않게)
    const keep = h.list[h.at]?.kind === 'new' ? h.at : h.at + 1
    h.list = [...h.list.slice(0, keep), input].slice(-100)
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
        // 새 노트 쓰기 화면은 만들고 나면 그 노트로 바뀐다
        const replace = !opts?.newTab && cur && (swappable(cur.kind) || cur.kind === 'new') && swappable(tab.kind)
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
      const id = model.idOf(label)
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

  const togglePin = useCallback(
    (id: string) => {
      const pinned = settings.pinned.includes(id)
      updateSettings((old) => ({ ...old, pinned: pinned ? old.pinned.filter((x) => x !== id) : [...old.pinned, id] }))
      say(pinned ? '고정을 풀었어요' : '왼쪽 위에 고정했어요')
    },
    [settings.pinned, updateSettings, say],
  )

  // 명령: 명령 찾기(⌘P)와 단축키가 같은 목록을 쓴다
  const currentNoteId = active.kind === 'note' ? active.id : null
  const commands: Command[] = [
    { id: 'find', group: '찾기', label: '모든 칸에서 찾기', icon: Search, run: () => setQuick(true) },
    { id: 'palette', group: '찾기', label: '명령 찾기', icon: CommandIcon, run: () => setPalette(true), hidden: true },
    { id: 'new-note', group: '노트', label: '새 노트', icon: FilePlus2, run: () => open({ kind: 'new', note: 'keyword' }) },
    {
      id: 'pin',
      group: '노트',
      label: currentNoteId && settings.pinned.includes(currentNoteId) ? '지금 노트 고정 풀기' : '지금 노트 왼쪽 위에 고정',
      icon: Pin,
      enabled: currentNoteId !== null,
      run: () => currentNoteId && togglePin(currentNoteId),
    },
    { id: 'graph', group: '열기', label: '그래프 뷰', icon: Waypoints, run: () => open({ kind: 'graph' }) },
    { id: 'structure', group: '열기', label: '구조 보기', icon: Network, run: () => open({ kind: 'structure' }) },
    { id: 'today', group: '열기', label: '오늘', icon: Sun, run: () => open({ kind: 'today' }) },
    { id: 'today-journal', group: '열기', label: '오늘 내 훈련 일지', icon: NotebookPen, run: () => open({ kind: 'journal', date: todayKey(), uid: user.uid }) },
    { id: 'feedback', group: '열기', label: '피드백 보관함', icon: MessageSquareText, run: () => open({ kind: 'feedback' }) },
    { id: 'board', group: '열기', label: '이야기거리 판', icon: LayoutDashboard, run: () => open({ kind: 'board' }) },
    { id: 'calendar', group: '열기', label: '공유 캘린더', icon: CalendarDays, run: () => open({ kind: 'calendar' }) },
    { id: 'manual', group: '열기', label: '스터디 매뉴얼', icon: BookOpenText, run: () => open({ kind: 'manual' }) },
    { id: 'activity', group: '열기', label: '새 소식', icon: Bell, run: () => open({ kind: 'activity' }) },
    { id: 'actor', group: '열기', label: '내 배우 페이지', icon: SquareUserRound, run: () => open({ kind: 'actor', uid: user.uid }) },
    { id: 'back', group: '이동', label: '뒤로', icon: Undo2, run: () => stepRef.current(-1) },
    { id: 'forward', group: '이동', label: '앞으로', icon: Redo2, run: () => stepRef.current(1) },
    { id: 'close-tab', group: '이동', label: '지금 탭 닫기', icon: X, enabled: active.kind !== 'graph', run: () => closeTab(active.key) },
    { id: 'toggle-left', group: '화면', label: '왼쪽 사이드바 여닫기', icon: PanelLeft, run: () => setPrefs({ leftOpen: !prefs.leftOpen, ...(narrow ? { rightOpen: false } : {}) }) },
    { id: 'toggle-right', group: '화면', label: '오른쪽 사이드바 여닫기', icon: PanelRight, run: () => setPrefs({ rightOpen: !prefs.rightOpen, ...(narrow ? { leftOpen: false } : {}) }) },
    { id: 'theme', group: '화면', label: dark ? '밝게 보기' : '어둡게 보기', icon: dark ? Sun : Moon, run: () => updateSettings({ theme: dark ? 'light' : 'dark' }) },
    { id: 'wide', group: '화면', label: settings.wide ? '본문을 읽기 좋은 폭으로' : '본문을 넓게', icon: MoveHorizontal, run: () => updateSettings({ wide: !settings.wide }) },
    { id: 'settings', group: '화면', label: '화면 설정 열기', icon: Settings2, run: () => { setSettingsTab('view'); mark(['updates']) } },
    { id: 'shortcuts', group: '화면', label: '단축키 보기·바꾸기', icon: Keyboard, run: () => setSettingsTab('hotkeys') },
  ]
  const commandsRef = useRef(commands)
  const settingsRef = useRef(settings)
  useEffect(() => {
    commandsRef.current = commands
    settingsRef.current = settings
  })
  const runCommand = useCallback(
    (id: string, fromPalette = false) => {
      const c = commandsRef.current.find((x) => x.id === id)
      if (!c || c.enabled === false) return
      c.run()
      if (fromPalette) updateSettings((old) => withRecent(old, id))
    },
    [updateSettings],
  )

  // 단축키. ⌘K는 ⌘O와 같은 찾기로 늘 둔다. ⌘W·⌘T처럼 브라우저가 쓰는 키는 쓰지 않는다
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing) return
      const combo = comboFromEvent(e)
      if (!combo) return
      if (combo === 'Mod+K') {
        e.preventDefault()
        setQuick(true)
        return
      }
      const typing = e.target instanceof HTMLElement && e.target.closest('input, textarea, [contenteditable]')
      // 창이 떠 있으면(찾기·설정 등) 단축키를 받지 않는다
      if (document.querySelector('[role="dialog"]')) return
      const id = hotkeyMap(commandsRef.current, settingsRef.current).get(combo)
      if (id) {
        // 글을 쓰는 중에는 ⌘[ ⌘] 같은 키가 들여쓰기와 겹칠 수 있어 뒤로·앞으로는 받지 않는다
        if (typing && (id === 'back' || id === 'forward')) return
        e.preventDefault()
        runCommand(id)
        return
      }
      if (typing) return
      // Alt+←/→ : 뒤로·앞으로 (늘 같은 키)
      if (e.altKey && e.key === 'ArrowLeft') {
        e.preventDefault()
        stepRef.current(-1)
      } else if (e.altKey && e.key === 'ArrowRight') {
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
  }, [runCommand])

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
    markSeen: mark,
    openName: () => setNameOpen(true),
    openMembers: () => setMembersOpen(true),
    settings,
    updateSettings,
    openSettings: (tab) => {
      setSettingsTab(tab ?? 'view')
      // 업데이트 소식은 설정을 열어 보면 본 것으로 친다
      if (!tab || tab === 'view') mark(['updates'])
    },
    openPalette: () => setPalette(true),
    hotkey: (id) => hotkeyOf(id, settings),
    togglePin,
    newNote: (note = 'keyword') => open({ kind: 'new', note }),
    narrow,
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
      <div className="flex h-dvh flex-col overflow-hidden bg-app pt-[var(--safe-top)] pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)] text-ink">
        <div className="flex min-h-0 flex-1">
          {!narrow && <Ribbon activeKind={active.kind} onNewNote={() => open({ kind: 'new', note: 'keyword' })} />}

          {!narrow && prefs.leftOpen && (
            <>
              <aside aria-label="노트 목록" className="shrink-0 overflow-hidden border-r border-line" style={{ width: prefs.leftWidth }}>
                {left}
              </aside>
              <Resizer side="left" width={prefs.leftWidth} defaultWidth={260} onWidth={(leftWidth) => setPrefs({ leftWidth })} className="-ml-1" />
            </>
          )}

          <main className="flex min-w-0 flex-1 flex-col">
            {narrow ? (
              <MobileTopBar
                tab={active}
                canBack={nav.back}
                canForward={nav.forward}
                onBack={() => step(-1)}
                onForward={() => step(1)}
                onNotes={() => setPrefs({ leftOpen: !prefs.leftOpen, rightOpen: false })}
                onLinks={() => setPrefs({ rightOpen: !prefs.rightOpen, leftOpen: false })}
              />
            ) : (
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
            )}
            <div className="relative min-h-0 flex-1 bg-surface">
              {/* 그래프는 탭을 옮겨도 위치를 지키도록 숨기기만 한다 */}
              <div className={cn('absolute inset-0', active.kind !== 'graph' && 'invisible')} aria-hidden={active.kind !== 'graph'}>
                <GraphView highlightLabel={highlight?.label ?? null} />
              </div>
              {active.kind === 'today' && <div className="absolute inset-0"><TodayView /></div>}
              {active.kind === 'note' && <div className="absolute inset-0"><NoteView id={active.id} edit={active.edit} /></div>}
              {active.kind === 'new' && <div className="absolute inset-0"><NewNoteView key={active.n} note={active.note} /></div>}
              {active.kind === 'structure' && <div className="absolute inset-0"><StructureView /></div>}
              {active.kind === 'calendar' && <div className="absolute inset-0"><CalendarView key={active.date ?? ''} date={active.date} /></div>}
              {active.kind === 'journal' && <div className="absolute inset-0"><JournalView date={active.date} uid={active.uid} /></div>}
              {active.kind === 'feedback' && <div className="absolute inset-0"><FeedbackView uid={active.uid} /></div>}
              {active.kind === 'board' && <div className="absolute inset-0"><BoardView /></div>}
              {active.kind === 'manual' && <div className="absolute inset-0"><ManualView key={active.jump ?? 0} jump={active.jump} /></div>}
              {active.kind === 'actor' && <div className="absolute inset-0"><ActorView key={active.uid} uid={active.uid} /></div>}
              {active.kind === 'activity' && <div className="absolute inset-0"><ActivityView /></div>}
              {active.kind === 'tag' && <div className="absolute inset-0"><TagView key={active.tag} tag={active.tag} /></div>}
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
        {narrow ? <MobileBar activeKind={active.kind} onNewNote={() => open({ kind: 'new', note: 'keyword' })} /> : <StatusBar noteId={currentId} notice={notice} />}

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
        {trashOpen && <TrashDialog onClose={() => setTrashOpen(false)} />}
        {welcome && <WelcomeDialog onClose={() => setWelcome(false)} />}
        {nameOpen && <NameDialog onClose={() => setNameOpen(false)} />}
        {membersOpen && <MembersDialog onClose={() => setMembersOpen(false)} />}
        {palette && <CommandPalette commands={commands} settings={settings} onRun={(id) => runCommand(id, true)} onClose={() => setPalette(false)} />}
        {settingsTab && (
          <SettingsDialog
            tab={settingsTab}
            commands={commands}
            deviceFontSize={prefs.deviceFontSize}
            onDeviceFontSize={(deviceFontSize) => setPrefs({ deviceFontSize })}
            onClose={() => setSettingsTab(null)}
          />
        )}
        <LinkPreview />

        {toast && (
          <div
            key={toast.id}
            role={toast.tone === 'error' ? 'alert' : 'status'}
            className={cn(
              'fixed bottom-[calc(4.5rem+var(--safe-bottom))] left-1/2 z-[70] max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-lg border bg-raised px-4 py-2 text-sm shadow-[0_8px_24px_rgb(var(--shadow)/0.14)]',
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
