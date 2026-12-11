'use client'

import { Maximize2, SlidersHorizontal } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { fragmentLabel } from '@/lib/graph'
import { buildGraph } from '@/lib/graph-data'
import { displayThought } from '@/lib/keyword'
import { cn } from '@/lib/utils'
import { useWs, type GraphFilters } from './context'
import GraphCanvas, { type GraphControls } from './graph-canvas'

/** 그래프 뷰 (첫 화면). 점을 누르면 고르고, 한 번 더 누르면 연다 */
export function GraphView({ highlightLabel }: { highlightLabel: string | null }) {
  const ws = useWs()
  const controls = useRef<GraphControls>(null)
  const [panel, setPanel] = useState(false)
  const { nodes, links } = useMemo(
    () => buildGraph(ws.model, { ...ws.filters, meUid: ws.user.uid }),
    [ws.model, ws.filters, ws.user.uid],
  )
  const selected = ws.selectedId ? ws.model.byId.get(ws.selectedId) : undefined

  const openNode = (id: string) => {
    if (id.startsWith('j:')) {
      const j = ws.model.journalById.get(id.slice(2))
      if (j) ws.open({ kind: 'journal', date: j.date, uid: j.createdBy.uid })
      return
    }
    ws.open({ kind: 'note', id }, { newTab: true })
  }

  return (
    <div className="relative h-full overflow-hidden bg-surface">
      <GraphCanvas
        nodes={nodes}
        links={links}
        selectedId={ws.selectedId}
        highlight={ws.highlight}
        personColors={ws.filters.personColors}
        relationLabels={ws.filters.relationLabels}
        onNodeClick={(id) => (id.startsWith('j:') ? openNode(id) : ws.select(id))}
        onNodeOpen={openNode}
        onBackgroundClick={() => ws.select(null)}
        controlRef={controls}
      />

      {ws.model.fragments.length === 0 && (
        <div className="absolute left-6 top-6 max-w-sm rounded-lg border border-line bg-raised p-4 text-sm leading-relaxed shadow-sm">
          <p className="font-semibold text-ink">아직 노트가 없어요</p>
          <p className="mt-1 text-ink-2">⌘O로 첫 개념을 만들거나, 왼쪽 아래 메뉴에서 옵시디언 노트를 가져와 보세요.</p>
          <Button size="sm" className="mt-3" onClick={ws.openQuick}>
            첫 노트 만들기
          </Button>
        </div>
      )}

      {highlightLabel && (
        <div className="absolute left-4 top-4 flex items-center gap-2 rounded-lg border border-line bg-raised py-1.5 pl-3 pr-1.5 text-sm text-ink shadow-sm">
          {highlightLabel}만 밝게 보고 있어요
          <Button size="sm" variant="ghost" onClick={() => ws.setHighlight(null)}>
            그만 보기
          </Button>
        </div>
      )}

      {/* 오른쪽 위: 표시 설정, 전체 보기 */}
      <div className="absolute right-3 top-3 flex flex-col items-end gap-1.5">
        <div className="flex gap-1.5">
          <IconChip label="표시 설정" active={panel} onClick={() => setPanel((v) => !v)}>
            <SlidersHorizontal />
          </IconChip>
          <IconChip label="전체 보기" onClick={() => controls.current?.fit()}>
            <Maximize2 />
          </IconChip>
        </div>
        {panel && <FilterPanel />}
      </div>

      {/* 왼쪽 아래: 고른 노트 미리보기 */}
      {selected && (
        <div className="absolute bottom-3 left-3 w-[min(22rem,calc(100%-1.5rem))] rounded-lg border border-line bg-raised p-3.5 shadow-[0_8px_24px_rgb(var(--shadow)/0.1)]">
          <p className="text-xs text-ink-3">{selected.kind === 'keyword' ? '개념 노트' : '메모'}</p>
          <p className="mt-0.5 font-semibold text-ink">{fragmentLabel(selected, 40)}</p>
          <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-ink-2">
            {selected.kind === 'keyword'
              ? displayThought(selected.body.replace(/^#+\s/gm, '')) || '아직 본문이 없어요.'
              : displayThought(selected.text)}
          </p>
          <div className="mt-2.5 flex items-center gap-2">
            <Button size="sm" onClick={() => openNode(selected.id)}>
              열기
            </Button>
            <span className="text-xs text-ink-3">점을 한 번 더 눌러도 열려요</span>
          </div>
        </div>
      )}
    </div>
  )
}

function IconChip({ label, active = false, onClick, children }: { label: string; active?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-pressed={active}
      title={label}
      className={cn(
        'flex size-8 items-center justify-center rounded-md border border-line bg-raised shadow-sm [&_svg]:size-4 [&_svg]:stroke-[1.75]',
        active ? 'text-accent' : 'text-ink-2 hover:text-ink',
      )}
    >
      {children}
    </button>
  )
}

function FilterPanel() {
  const ws = useWs()
  const f = ws.filters
  const row = (key: keyof GraphFilters, label: string, hint?: string) => (
    <label className="flex cursor-pointer items-start gap-2.5 rounded-md px-2 py-1.5 hover:bg-hover">
      <input
        type="checkbox"
        checked={f[key]}
        onChange={(e) => ws.setFilters({ ...f, [key]: e.target.checked })}
        className="mt-0.5 size-4 accent-[var(--accent)]"
      />
      <span>
        <span className="text-ink">{label}</span>
        {hint && <span className="block text-xs text-ink-3">{hint}</span>}
      </span>
    </label>
  )
  return (
    <div className="w-60 rounded-lg border border-line bg-raised p-1.5 text-sm shadow-[0_12px_32px_rgb(var(--shadow)/0.12)]">
      <p className="px-2 pb-1 pt-1 text-xs font-semibold text-ink-3">보이기</p>
      {row('memos', '메모')}
      {row('journals', '훈련 일지', '일지가 [[링크]]한 개념과 이어져요')}
      {row('isolated', '외딴 노트', '아직 아무 데도 이어지지 않은 노트')}
      <p className="px-2 pb-1 pt-2 text-xs font-semibold text-ink-3">선</p>
      {row('relationLabels', '관계 글자', '가까이 보거나 고르면 보여요')}
      {row('personColors', '사람 색으로 보기', '누가 이었는지 선 색으로')}
      {f.personColors && (
        <ul className="mx-2 mb-1 mt-1 space-y-1 border-t border-line pt-2">
          {ws.model.people.map((p) => (
            <li key={p.uid} className="flex items-center gap-2 text-[13px]">
              <span className="h-[3px] w-4 rounded-full" style={{ background: p.color }} />
              <span className="truncate text-ink-2">{p.uid === ws.user.uid && p.name !== '나' ? `${p.name} (나)` : p.name}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
