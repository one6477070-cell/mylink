'use client'

import { ArrowDown, ArrowRight, X } from 'lucide-react'
import { useMemo } from 'react'
import { Tape } from '@/components/tape'
import { Button } from '@/components/ui/button'
import type { MapModel } from '@/lib/graph'
import { RELATIONS } from '@/lib/relations'
import { buildStructure, type Structure, type TreeNode } from '@/lib/structure'
import { cn } from '@/lib/utils'

export type StructureTab = 'tree' | 'flow'

type Props = {
  model: MapModel
  tab: StructureTab
  selectedNoteId: string | null
  onTab: (tab: StructureTab) => void
  onClose: () => void
  onSelectNote: (id: string) => void
  onShowOnMap: (tab: StructureTab) => void
}

/**
 * 구조 보기(시각 MOC). 이어 둔 관계에서 저절로 계산한다.
 * - 위계: '포함' 관계의 나무. 왼쪽 → 오른쪽으로 내려가고, '다음 단계'로 이은 형제는 위 → 아래 화살표
 * - 흐름: '다음 단계'·'발전'·'영향'을 따라 1단계, 2단계, … 로 줄 세운 계보
 */
export function StructureView({ model, tab, selectedNoteId, onTab, onClose, onSelectNote, onShowOnMap }: Props) {
  const structure = useMemo(() => buildStructure(model), [model])
  const empty = tab === 'tree' ? structure.trees.length === 0 : structure.layers.length === 0

  return (
    <section
      aria-label="구조 보기"
      className="absolute z-[25] flex flex-col overflow-hidden border-floor-line bg-floor-raised/[0.97] shadow-[0_12px_40px_rgb(0_0_0/0.45)] backdrop-blur max-md:inset-x-0 max-md:bottom-0 max-md:top-[3.75rem] max-md:rounded-t-xl max-md:border-t md:bottom-4 md:left-4 md:top-[4.5rem] md:w-[min(42rem,calc(100%-27rem))] md:rounded-xl md:border"
    >
      <div className="flex items-center gap-2 border-b border-floor-line py-1.5 pl-3 pr-2">
        <div role="tablist" aria-label="구조 보기 방식" className="flex h-9 items-center rounded-md border border-floor-line p-0.5">
          {(
            [
              ['tree', '위계'],
              ['flow', '흐름'],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={tab === value}
              onClick={() => onTab(value)}
              className={cn(
                'h-full rounded-[4px] px-3 text-sm outline-offset-1 focus-visible:outline-2 focus-visible:outline-ring',
                tab === value ? 'bg-white/12 font-semibold text-chalk' : 'text-chalk-dim hover:text-chalk',
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <p className="hidden text-xs text-chalk-dim sm:block">
          {tab === 'tree' ? '‘포함’으로 이은 상위·하위 개념' : '‘다음 단계’·‘발전’·‘영향’을 따라간 순서'}
        </p>
        <Button variant="ghost" size="icon" onClick={onClose} aria-label="구조 보기 닫기" className="ml-auto">
          <X />
        </Button>
      </div>

      <div className="min-h-0 flex-1 overflow-auto overscroll-contain px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4">
        {empty ? (
          <p className="max-w-md text-sm leading-relaxed text-chalk-dim">
            {tab === 'tree'
              ? '아직 위계가 없어요. 노트를 열고 잇기에서 ‘하위 개념으로 포함함’이나 ‘상위 개념에 포함됨’을 골라 이어 보세요.'
              : '아직 흐름이 없어요. 노트를 열고 잇기에서 ‘다음 단계’, ‘영향’, ‘발전’을 골라 이어 보세요.'}
          </p>
        ) : (
          <>
            <Button size="sm" variant="ghost" className="-ml-2 mb-3" onClick={() => onShowOnMap(tab)}>
              지도에서 {tab === 'tree' ? '위계' : '흐름'}에 든 노트만 보기
            </Button>
            {tab === 'tree' ? (
              <Branch nodes={structure.trees} depth={0} model={model} selectedNoteId={selectedNoteId} onSelectNote={onSelectNote} />
            ) : (
              <Flow structure={structure} model={model} selectedNoteId={selectedNoteId} onSelectNote={onSelectNote} />
            )}
          </>
        )}

        {structure.loose.length > 0 && (
          <div className="mt-8 border-t border-floor-line pt-4">
            <p className="text-sm font-semibold text-chalk">아직 구조에 들어가지 않은 개념 {structure.loose.length}</p>
            <p className="mt-1 text-xs leading-relaxed text-chalk-dim">눌러서 열고, 위계나 흐름 관계로 이어 주세요.</p>
            <ul className="mt-3 flex flex-wrap gap-2">
              {structure.loose.map((id) => (
                <li key={id}>
                  <NoteChip id={id} model={model} selected={id === selectedNoteId} onSelect={onSelectNote} small dashed />
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  )
}

function NoteChip({
  id,
  model,
  selected,
  onSelect,
  small = false,
  dashed = false,
}: {
  id: string
  model: MapModel
  selected: boolean
  onSelect: (id: string) => void
  small?: boolean
  dashed?: boolean
}) {
  const f = model.byId.get(id)
  if (!f) return null
  return (
    <button
      type="button"
      onClick={() => onSelect(id)}
      aria-pressed={selected}
      className={cn('rounded-[3px] text-left outline-offset-2 hover:opacity-90', selected && 'outline outline-2 outline-white')}
    >
      {dashed ? (
        <span className="inline-block rounded-[3px] border border-dashed border-white/60 px-2 py-0.5 font-marker text-[17px] text-chalk">
          {f.text}
        </span>
      ) : (
        <Tape className={small ? 'text-[17px]' : 'text-[20px]'}>{f.text}</Tape>
      )}
    </button>
  )
}

type BranchProps = {
  nodes: TreeNode[]
  depth: number
  model: MapModel
  selectedNoteId: string | null
  onSelectNote: (id: string) => void
}

/** 한 단계의 형제들. '다음 단계'로 이어진 형제는 번호와 아래 화살표 */
function Branch({ nodes, depth, ...rest }: BranchProps) {
  // 순서 번호: '다음 단계'로 이어진 줄에만 붙인다
  const numbers = new Map<string, number>()
  nodes.forEach((n, i) => {
    const linkedNext = nodes[i + 1]?.afterPrev
    if (n.afterPrev || linkedNext) numbers.set(n.id, n.afterPrev ? (numbers.get(nodes[i - 1].id) ?? 1) + 1 : 1)
  })
  return (
    <ol className={cn('flex flex-col', depth > 0 && 'relative ml-3 border-l border-white/25 pl-5')}>
      {nodes.map((n, i) => (
        <li key={n.id} className="relative">
          {n.afterPrev && (
            <span aria-label="다음 단계" className="flex h-5 items-center pl-[0.35rem] text-chalk-dim">
              <ArrowDown className="size-4" />
            </span>
          )}
          {depth > 0 && !n.afterPrev && <span aria-hidden className="absolute -left-5 top-[1.15rem] w-4 border-t border-white/25" />}
          <div className={cn('flex items-center gap-2', !n.afterPrev && i > 0 && 'mt-1.5', 'py-0.5')}>
            {numbers.has(n.id) && (
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full border border-white/60 text-xs font-semibold text-chalk">
                {numbers.get(n.id)}
              </span>
            )}
            <NoteChip id={n.id} model={rest.model} selected={n.id === rest.selectedNoteId} onSelect={rest.onSelectNote} small={depth > 0} />
          </div>
          {n.children.length > 0 && <Branch nodes={n.children} depth={depth + 1} {...rest} />}
        </li>
      ))}
    </ol>
  )
}

/** 흐름: 단계마다 한 칸. 칸 안의 노트 밑에 어디서 왔는지 적는다 */
function Flow({
  structure,
  model,
  selectedNoteId,
  onSelectNote,
}: {
  structure: Structure
  model: MapModel
  selectedNoteId: string | null
  onSelectNote: (id: string) => void
}) {
  return (
    <ol className="flex flex-col gap-3 md:flex-row md:items-start md:gap-0">
      {structure.layers.map((ids, i) => (
        <li key={i} className="flex flex-col md:flex-row md:items-start">
          {i > 0 && (
            <span aria-hidden className="flex justify-start pl-3 text-chalk-dim md:px-2 md:pt-9">
              <ArrowDown className="size-4 md:hidden" />
              <ArrowRight className="hidden size-4 md:block" />
            </span>
          )}
          <div className="md:w-[11.5rem]">
            <p className="text-xs font-semibold text-chalk-dim">{i + 1}단계</p>
            <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-3 md:flex-col">
              {ids.map((id) => {
                const from = structure.flowIn.get(id) ?? []
                return (
                  <li key={id}>
                    <NoteChip id={id} model={model} selected={id === selectedNoteId} onSelect={onSelectNote} small />
                    {from.length > 0 && (
                      <p className="mt-1 text-xs leading-snug text-chalk-dim">
                        {from
                          .map((e) => `${model.byId.get(e.from)?.text ?? ''}에서 ${RELATIONS[e.rel].label}`)
                          .join(', ')}
                      </p>
                    )}
                  </li>
                )
              })}
            </ul>
          </div>
        </li>
      ))}
    </ol>
  )
}
