'use client'

import type { ReactNode } from 'react'
import type { Person } from '@/lib/types'
import { cn } from '@/lib/utils'
import { useWs } from './context'

/** 거르기 칩: 켜진 것만 강조색. color는 사람 색(누가)을 뜻할 때만 */
export function FilterChip({ active, onClick, color, children }: { active: boolean; onClick: () => void; color?: string; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'flex h-8 items-center gap-1.5 rounded-full border px-3 text-[13px]',
        active ? 'border-accent bg-accent-soft font-semibold text-accent' : 'border-line bg-raised text-ink-2 hover:text-ink',
      )}
    >
      {color && <span className="size-2 rounded-full" style={{ background: color }} />}
      {children}
    </button>
  )
}

/** 사람 이름: 사람 색 점과 함께. 누르면 그 사람의 배우 페이지로 */
export function PersonName({ person, className }: { person: Person; className?: string }) {
  const ws = useWs()
  const me = person.uid === ws.user.uid
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation()
        ws.open({ kind: 'actor', uid: person.uid })
      }}
      title={`${me ? '내' : `${person.name}님`} 배우 페이지`}
      className={cn('inline-flex items-center gap-1 rounded hover:text-ink hover:underline', className)}
    >
      <span className="size-1.5 shrink-0 rounded-full" style={{ background: ws.model.colorOf(person.uid) }} />
      {me ? '나' : person.name}
    </button>
  )
}

/** 칸 맨 위 제목과 한 줄 설명 */
export function ViewHeader({ title, desc, children }: { title: string; desc: string; children?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end gap-3">
      {/* 버튼이 많아도 제목이 좁아지지 않게: 16rem보다 좁아지면 버튼이 아랫줄로 내려간다 */}
      <div className="min-w-0 flex-[1_1_16rem]">
        <h1 className="text-[26px] font-bold leading-tight text-ink">{title}</h1>
        <p className="mt-1 text-sm text-ink-2">{desc}</p>
      </div>
      {children}
    </header>
  )
}

/**
 * 지금 스터디원: 팀 지도에서는 멤버 목록에 있는 사람만 (운영진이 내보낸 사람은 숨긴다, 쓴 글은 그대로).
 * 체험 지도는 멤버 목록이 없어서 글을 쓴 사람 모두
 */
export function currentPeople(ws: ReturnType<typeof useWs>) {
  if (ws.store.mode !== 'team') return ws.model.people
  const ids = new Set(ws.model.members.map((m) => m.uid))
  return ws.model.people.filter((p) => ids.has(p.uid))
}

/** 스터디원 고르기 상자 (나를 빼고 싶으면 exclude) */
export function PersonSelect({
  value,
  onChange,
  label,
  exclude,
  placeholder = '사람 고르기',
}: {
  value: string
  onChange: (p: Person | null) => void
  label: string
  exclude?: string
  placeholder?: string
}) {
  const ws = useWs()
  const people = currentPeople(ws).filter((p) => p.uid !== exclude)
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => {
        const p = people.find((x) => x.uid === e.target.value)
        onChange(p ? { uid: p.uid, name: p.name } : null)
      }}
      className="h-9 rounded-md border border-line bg-raised px-2 text-sm text-ink outline-none focus-visible:border-accent"
    >
      <option value="">{placeholder}</option>
      {people.map((p) => (
        <option key={p.uid} value={p.uid}>
          {p.uid === ws.user.uid ? '나' : p.name}
        </option>
      ))}
    </select>
  )
}

/** 그날 일정 고르기 (어떤 훈련이었는지) */
export function EventSelect({ date, value, onChange }: { date: string; value: string | null; onChange: (id: string | null) => void }) {
  const ws = useWs()
  const events = ws.model.events.filter((e) => e.date === date)
  if (events.length === 0) return <span className="text-[13px] text-ink-3">이날 캘린더 일정이 없어요</span>
  return (
    <select
      aria-label="어떤 훈련이었는지"
      value={value ?? ''}
      onChange={(e) => onChange(e.target.value || null)}
      className="h-9 rounded-md border border-line bg-raised px-2 text-sm text-ink outline-none focus-visible:border-accent"
    >
      <option value="">일정 고르지 않기</option>
      {events.map((e) => (
        <option key={e.id} value={e.id}>
          {e.title}
        </option>
      ))}
    </select>
  )
}

/** 'MM.DD (요일)' */
export function shortDay(date: string): string {
  const d = new Date(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8)), 12)
  return `${Number(date.slice(5, 7))}월 ${Number(date.slice(8))}일 (${'일월화수목금토'[d.getDay()]})`
}
