'use client'

import { ArrowDown, ArrowRight, Waypoints } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { RELATIONS } from '@/lib/relations'
import { buildStructure, structureIds, type Structure, type TreeNode } from '@/lib/structure'
import { cn } from '@/lib/utils'
import { useWs } from './context'

type Mode = 'tree' | 'flow'

/**
 * 구조 보기(시각 MOC). 이어 둔 관계에서 저절로 계산한다.
 * - 위계: '포함' 관계의 나무. '다음 단계'로 이은 형제는 번호와 아래 화살표
 * - 흐름: '다음 단계'·'발전'·'영향'을 따라 1단계, 2단계, … 로 줄 세운 계보
 */
export function StructureView() {
  const ws = useWs()
  const [mode, setMode] = useState<Mode>('tree')
  const structure = useMemo(() => buildStructure(ws.model), [ws.model])
  const empty = mode === 'tree' ? structure.trees.length === 0 : structure.layers.length === 0

  return (
    <div className="thin-scroll h-full overflow-auto">
      <div className="px-6 pb-24 pt-6 md:px-12">
        <h1 className="text-2xl font-bold tracking-tight text-ink">구조 보기</h1>
        <p className="mt-1 text-sm text-ink-2">따로 목차를 쓰지 않아도, 이어 둔 관계로 저절로 정리돼요.</p>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <div role="tablist" aria-label="구조 보기 방식" className="flex h-9 items-center rounded-lg border border-line bg-raised p-0.5">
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
                aria-selected={mode === value}
                onClick={() => setMode(value)}
                className={cn(
                  'h-full rounded-md px-3.5 text-sm',
                  mode === value ? 'bg-accent-soft font-semibold text-accent' : 'text-ink-2 hover:text-ink',
                )}
              >
                {label}
              </button>
            ))}
          </div>
          <p className="text-[13px] text-ink-3">
            {mode === 'tree' ? '‘포함’으로 이은 상위·하위 개념' : '‘다음 단계’·‘발전’·‘영향’을 따라간 순서'}
          </p>
          {!empty && (
            <Button
              size="sm"
              variant="outline"
              className="ml-auto"
              onClick={() => {
                ws.setHighlight({ ids: structureIds(structure, mode), label: mode === 'tree' ? '위계에 든 노트' : '흐름에 든 노트' })
                ws.open({ kind: 'graph' })
              }}
            >
              <Waypoints /> 그래프에서 이것만 보기
            </Button>
          )}
        </div>

        <div className="mt-6">
          {empty ? (
            <p className="max-w-md text-sm leading-relaxed text-ink-2">
              {mode === 'tree'
                ? '아직 위계가 없어요. 노트를 열고 오른쪽 ‘잇기’에서 ‘하위 개념으로 포함함’이나 ‘상위 개념에 포함됨’을 골라 이어 보세요.'
                : '아직 흐름이 없어요. 노트를 열고 오른쪽 ‘잇기’에서 ‘다음 단계’, ‘영향’, ‘발전’을 골라 이어 보세요.'}
            </p>
          ) : mode === 'tree' ? (
            <Branch nodes={structure.trees} depth={0} />
          ) : (
            <Flow structure={structure} />
          )}
        </div>

        {structure.loose.length > 0 && (
          <div className="mt-10 border-t border-line pt-5">
            <p className="text-sm font-semibold text-ink">아직 구조에 들어가지 않은 개념 {structure.loose.length}</p>
            <p className="mt-1 text-xs leading-relaxed text-ink-3">눌러서 열고, 위계나 흐름 관계로 이어 주세요.</p>
            <ul className="mt-3 flex flex-wrap gap-2">
              {structure.loose.map((id) => (
                <li key={id}>
                  <NoteChip id={id} dashed />
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  )
}

function NoteChip({ id, dashed = false, strong = false }: { id: string; dashed?: boolean; strong?: boolean }) {
  const ws = useWs()
  const f = ws.model.byId.get(id)
  if (!f) return null
  return (
    <button
      type="button"
      onClick={() => ws.open({ kind: 'note', id })}
      className={cn(
        'rounded-md border px-2.5 py-1 text-left text-sm transition-colors hover:border-accent hover:text-accent',
        dashed ? 'border-dashed border-line-strong text-ink-2' : 'border-line bg-raised text-ink shadow-[0_1px_0_rgb(40_30_20/0.04)]',
        strong && 'font-semibold',
      )}
    >
      {f.text}
    </button>
  )
}

/** 한 단계의 형제들. '다음 단계'로 이어진 형제는 번호와 아래 화살표 */
function Branch({ nodes, depth }: { nodes: TreeNode[]; depth: number }) {
  const numbers = new Map<string, number>()
  nodes.forEach((n, i) => {
    const linkedNext = nodes[i + 1]?.afterPrev
    if (n.afterPrev || linkedNext) numbers.set(n.id, n.afterPrev ? (numbers.get(nodes[i - 1].id) ?? 1) + 1 : 1)
  })
  return (
    <ol className={cn('flex flex-col', depth > 0 && 'relative ml-3 border-l border-line-strong pl-5')}>
      {nodes.map((n, i) => (
        <li key={n.id} className="relative">
          {n.afterPrev && (
            <span aria-label="다음 단계" className="flex h-5 items-center pl-[0.35rem] text-ink-3">
              <ArrowDown className="size-4" strokeWidth={1.75} />
            </span>
          )}
          {depth > 0 && !n.afterPrev && <span aria-hidden className="absolute -left-5 top-[1.05rem] w-4 border-t border-line-strong" />}
          <div className={cn('flex items-center gap-2 py-0.5', !n.afterPrev && i > 0 && 'mt-1.5')}>
            {numbers.has(n.id) && (
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold text-accent">
                {numbers.get(n.id)}
              </span>
            )}
            <NoteChip id={n.id} strong={depth === 0} />
          </div>
          {n.children.length > 0 && <Branch nodes={n.children} depth={depth + 1} />}
        </li>
      ))}
    </ol>
  )
}

/** 흐름: 단계마다 한 칸. 칸 안의 노트 밑에 어디서 왔는지 적는다 */
function Flow({ structure }: { structure: Structure }) {
  const ws = useWs()
  return (
    <ol className="flex flex-col gap-3 md:flex-row md:items-start md:gap-0">
      {structure.layers.map((ids, i) => (
        <li key={i} className="flex flex-col md:flex-row md:items-start">
          {i > 0 && (
            <span aria-hidden className="flex justify-start pl-3 text-ink-3 md:px-2 md:pt-8">
              <ArrowDown className="size-4 md:hidden" strokeWidth={1.75} />
              <ArrowRight className="hidden size-4 md:block" strokeWidth={1.75} />
            </span>
          )}
          <div className="md:w-[11.5rem]">
            <p className="text-xs font-semibold text-ink-3">{i + 1}단계</p>
            <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-3 md:flex-col">
              {ids.map((id) => {
                const from = structure.flowIn.get(id) ?? []
                return (
                  <li key={id}>
                    <NoteChip id={id} />
                    {from.length > 0 && (
                      <p className="mt-1 text-xs leading-snug text-ink-3">
                        {from.map((e) => `${ws.model.byId.get(e.from)?.text ?? ''}에서 ${RELATIONS[e.rel].label}`).join(', ')}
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
