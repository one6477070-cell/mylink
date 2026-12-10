'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { buildModel, fragmentLabel, hasMyLink } from '@/lib/graph'
import { keywordId } from '@/lib/keyword'
import { describeError } from '@/lib/misc'
import { buildStructure, structureIds } from '@/lib/structure'
import { throwFragment } from '@/lib/store/actions'
import type { MapStore } from '@/lib/store/types'
import type { FragmentKind, Link, MapData, Person } from '@/lib/types'
import { cn } from '@/lib/utils'
import { Composer } from './composer'
import { FragmentPanel } from './fragment-panel'
import GraphCanvas, { type GraphControls } from './graph-canvas'
import { Legend } from './legend'
import { endsOf, type RelationChoice } from './relation-select'
import { StructureView, type StructureTab } from './structure-view'
import { TopBar } from './top-bar'

type Toast = { id: number; text: string; tone: 'info' | 'error' }

export default function MapView({
  store,
  user,
  data,
  notice,
}: {
  store: MapStore
  user: Person
  data: MapData
  notice?: string
}) {
  const model = useMemo(() => buildModel(data), [data])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [picking, setPicking] = useState(false)
  const [pickChoice, setPickChoice] = useState<RelationChoice>({ rel: 'related', out: true })
  const [structureOpen, setStructureOpen] = useState(false)
  const [structureTab, setStructureTab] = useState<StructureTab>('tree')
  /** 지도에서 위계나 흐름에 든 노트만 밝게 보는 중 */
  const [spot, setSpot] = useState<StructureTab | null>(null)
  const [toast, setToast] = useState<Toast | null>(null)
  const controls = useRef<GraphControls>(null)
  const isolatedTurn = useRef(0)

  // 다른 사람이 지운 조각이면 패널은 저절로 닫힌다
  const selected = selectedId ? (model.byId.get(selectedId) ?? null) : null
  const isPicking = picking && selected !== null
  const highlight = useMemo(() => (spot ? structureIds(buildStructure(model), spot) : null), [model, spot])

  const say = useCallback((text: string, tone: Toast['tone'] = 'info') => {
    setToast({ id: Date.now(), text, tone })
  }, [])

  useEffect(() => {
    if (!toast) return
    const t = window.setTimeout(() => setToast(null), toast.tone === 'error' ? 6000 : 2400)
    return () => window.clearTimeout(t)
  }, [toast])

  /** 저장소 작업을 돌리고, 실패하면 이유를 알려 준다 */
  const run = useCallback(
    async (job: () => Promise<void>) => {
      try {
        await job()
        return true
      } catch (e) {
        say(describeError(e), 'error')
        return false
      }
    },
    [say],
  )

  /** 조각을 화면 가운데로. 패널에 가리는 만큼 비켜 준다 */
  const focus = useCallback((id: string) => {
    const wide = window.matchMedia('(min-width: 768px)').matches
    controls.current?.focus(id, wide ? { x: 190, y: 0 } : { x: 0, y: window.innerHeight * 0.26 })
  }, [])

  const select = useCallback(
    (id: string | null, center = false) => {
      setSelectedId(id)
      setPicking(false)
      if (id && center) window.setTimeout(() => focus(id), 60)
    },
    [focus],
  )

  const handleThrow = (kind: FragmentKind, text: string) =>
    run(async () => {
      const merged = kind === 'keyword' && model.byId.has(keywordId(text))
      const id = await throwFragment(store, user, kind, text)
      select(id, true)
      say(merged ? '같은 개념이 있어서 그 자리로 모였어요' : '던졌어요')
    })

  /** self(지금 노트)와 other를 choice 관계로 잇는다. 내가 이미 이었으면 관계만 바꾼다 */
  const connect = (self: string, other: string, choice: RelationChoice) =>
    run(async () => {
      setPicking(false)
      const [from, to] = endsOf(choice, self, other)
      if (hasMyLink(model, self, other, user.uid)) {
        await store.connect(user, from, to, choice.rel)
        say('관계를 바꿨어요')
        return
      }
      await store.connect(user, from, to, choice.rel)
      say('이었어요')
    })

  const changeRelation = (link: Link, self: string, choice: RelationChoice) =>
    run(async () => {
      const other = link.a === self ? link.b : link.a
      const [from, to] = endsOf(choice, self, other)
      await store.connect(user, from, to, choice.rel)
      say('관계를 바꿨어요')
    })

  const throwAndConnect = (self: string, label: string, choice: RelationChoice) =>
    run(async () => {
      const id = await store.addKeyword(user, label, { asThrower: true })
      const [from, to] = endsOf(choice, self, id)
      await store.connect(user, from, to, choice.rel)
      say('새 개념을 던지고 이었어요')
    })

  /** 본문이나 목차의 [[링크]]가 아직 없는 노트일 때 */
  const createNote = (label: string) =>
    run(async () => {
      const id = await store.addKeyword(user, label, { asThrower: true })
      select(id, true)
      say('던졌어요')
    })

  const saveBody = (id: string, body: string) =>
    run(async () => {
      await store.updateBody(user, id, body)
      say('고쳤어요')
    })

  const showOnMap = (tab: StructureTab) => {
    setSpot(tab)
    setStructureOpen(false)
    select(null)
    window.setTimeout(() => controls.current?.fit(), 60)
  }

  const disconnect = (linkId: string) =>
    run(async () => {
      await store.disconnect(user, linkId)
      say('선을 끊었어요')
    })

  const remove = (id: string) =>
    run(async () => {
      await store.removeFragment(user, id)
      select(null)
      say('지웠어요')
    })

  const handleNodeClick = (id: string) => {
    if (isPicking && selectedId && id !== selectedId) {
      void connect(selectedId, id, pickChoice)
      return
    }
    select(id)
  }

  const handleBackgroundClick = () => {
    if (isPicking) setPicking(false)
    else select(null)
  }

  const showNextIsolated = () => {
    if (model.isolated.length === 0) return
    const f = model.isolated[isolatedTurn.current % model.isolated.length]
    isolatedTurn.current += 1
    select(f.id, true)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (picking) setPicking(false)
      else if (selectedId) setSelectedId(null)
      else setStructureOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [picking, selectedId])

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-floor">
      <GraphCanvas
        model={model}
        selectedId={selectedId}
        pickingFromId={isPicking ? selectedId : null}
        highlight={highlight}
        meUid={user.uid}
        onNodeClick={handleNodeClick}
        onBackgroundClick={handleBackgroundClick}
        controlRef={controls}
      />

      <TopBar
        store={store}
        user={user}
        model={model}
        notice={notice}
        structureOpen={structureOpen}
        onToggleStructure={() => setStructureOpen((v) => !v)}
        onFind={(id) => select(id, true)}
      />

      {/* 상단 안내 줄: 지도에서 고르는 중이면 그 안내, 아니면 알림 */}
      <div aria-live="polite" className="pointer-events-none absolute left-3 right-3 top-[4.25rem] z-30 md:left-4 md:right-auto md:max-w-md">
        {isPicking && selected ? (
          <div className="pointer-events-auto flex items-center gap-3 rounded-lg border border-white/60 bg-floor-raised px-3 py-2 text-[15px] text-chalk">
            <span className="min-w-0 flex-1">‘{fragmentLabel(selected, 16)}’에 이을 노트를 지도에서 눌러 주세요.</span>
            <Button variant="ghost" size="sm" onClick={() => setPicking(false)}>
              그만두기
            </Button>
          </div>
        ) : toast ? (
            <p
              key={toast.id}
              role={toast.tone === 'error' ? 'alert' : 'status'}
              className={cn(
                'inline-block rounded-lg border bg-floor-raised px-3 py-2 text-[15px] leading-relaxed',
                toast.tone === 'error' ? 'border-destructive/60 text-chalk' : 'border-floor-line text-chalk',
              )}
            >
              {toast.text}
            </p>
        ) : (
          spot && (
            <div className="pointer-events-auto flex items-center gap-3 rounded-lg border border-white/60 bg-floor-raised px-3 py-2 text-[15px] text-chalk">
              <span className="min-w-0 flex-1">{spot === 'tree' ? '위계' : '흐름'}에 든 노트만 밝게 보고 있어요.</span>
              <Button variant="ghost" size="sm" onClick={() => setSpot(null)}>
                그만 보기
              </Button>
            </div>
          )
        )}
      </div>

      {model.fragments.length === 0 && (
        <p className="absolute left-4 top-[8rem] z-10 max-w-xs leading-relaxed text-chalk-dim md:left-6">
          아직 바닥이 비어 있어요. 아래에 개념 하나를 던져 보세요.
        </p>
      )}

      <Legend
        model={model}
        meUid={user.uid}
        onNextIsolated={showNextIsolated}
        onFit={() => controls.current?.fit()}
        className={cn((selected || isPicking) && 'hidden')}
      />

      <Composer onThrow={handleThrow} className={cn((selected || structureOpen) && 'max-md:hidden', structureOpen && 'md:hidden')} />

      {structureOpen && (
        <StructureView
          model={model}
          tab={structureTab}
          selectedNoteId={selectedId}
          onTab={setStructureTab}
          onClose={() => setStructureOpen(false)}
          onSelectNote={(id) => select(id)}
          onShowOnMap={showOnMap}
        />
      )}

      {selected && (
        <FragmentPanel
          key={selected.id}
          model={model}
          fragment={selected}
          user={user}
          picking={isPicking}
          onClose={() => select(null)}
          onSelect={(id) => select(id, true)}
          onCreateNote={(label) => void createNote(label)}
          onStartPicking={(choice) => {
            setPickChoice(choice)
            setPicking(true)
          }}
          onConnect={(id, choice) => void connect(selected.id, id, choice)}
          onThrowAndConnect={(label, choice) => void throwAndConnect(selected.id, label, choice)}
          onChangeRelation={(link, choice) => void changeRelation(link, selected.id, choice)}
          onSaveBody={(body) => saveBody(selected.id, body)}
          onDisconnect={(id) => void disconnect(id)}
          onRemove={() => void remove(selected.id)}
        />
      )}
    </div>
  )
}
