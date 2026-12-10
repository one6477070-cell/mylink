'use client'

import { inputClass } from '@/components/ui/input'
import { RELATIONS, RELATION_ORDER } from '@/lib/relations'
import type { Link, Relation } from '@/lib/types'
import { cn } from '@/lib/utils'

/** 잇는 관계와 방향. out이면 지금 노트 → 상대 노트 */
export type RelationChoice = { rel: Relation; out: boolean }

/** 지금 노트에서 본 이 선의 관계 */
export function choiceOf(link: Link, id: string): RelationChoice {
  return { rel: link.rel, out: link.from ? link.from === id : true }
}

/** 지금 노트(this)와 상대(other)를 잇는 순서: [from, to] */
export function endsOf(choice: RelationChoice, self: string, other: string): [string, string] {
  return choice.out ? [self, other] : [other, self]
}

/** 지금 노트를 주어로 읽는 선택지 */
const OPTIONS: { value: string; label: string }[] = RELATION_ORDER.flatMap((rel) => {
  const r = RELATIONS[rel]
  if (!r.directed) return [{ value: `${rel}:out`, label: r.label }]
  const phrase: Record<string, [string, string]> = {
    includes: ['→ 하위 개념으로 포함함', '← 상위 개념에 포함됨'],
    next: ['→ 다음 단계로 이어짐', '← 앞 단계에서 이어짐'],
    influences: ['→ 이 노트가 영향을 줌', '← 이 노트가 영향을 받음'],
    develops: ['→ 이 노트를 바탕으로 발전함', '← 이 노트가 이어받아 발전시킴'],
  }
  const [out, inn] = phrase[rel]
  return [
    { value: `${rel}:out`, label: out },
    { value: `${rel}:in`, label: inn },
  ]
})

export function RelationSelect({
  value,
  onChange,
  label,
  compact = false,
  className,
}: {
  value: RelationChoice
  onChange: (c: RelationChoice) => void
  label: string
  compact?: boolean
  className?: string
}) {
  const current = `${value.rel}:${RELATIONS[value.rel].directed && !value.out ? 'in' : 'out'}`
  return (
    <select
      value={current}
      aria-label={label}
      onChange={(e) => {
        const [rel, dir] = e.target.value.split(':') as [Relation, string]
        onChange({ rel, out: dir !== 'in' })
      }}
      className={cn(inputClass, compact ? 'h-8 w-auto max-w-full text-sm md:text-sm' : 'h-10', 'appearance-auto bg-floor', className)}
    >
      {OPTIONS.map((o) => (
        <option key={o.value} value={o.value}>
          {compact ? o.label : `관계: ${o.label}`}
        </option>
      ))}
    </select>
  )
}
