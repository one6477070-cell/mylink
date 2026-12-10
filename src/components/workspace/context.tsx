'use client'

import { createContext, useContext } from 'react'
import type { MapModel } from '@/lib/graph'
import type { MapStore } from '@/lib/store/types'
import type { Person } from '@/lib/types'

/** 가운데 탭. 맨 앞 '그래프'는 닫을 수 없다 */
export type Tab =
  | { key: 'graph'; kind: 'graph' }
  | { key: string; kind: 'note'; id: string }
  | { key: 'structure'; kind: 'structure' }
  | { key: 'calendar'; kind: 'calendar' }
  | { key: string; kind: 'journal'; date: string; uid: string }

export type TabInput =
  | { kind: 'graph' }
  | { kind: 'note'; id: string }
  | { kind: 'structure' }
  | { kind: 'calendar' }
  | { kind: 'journal'; date: string; uid: string }

export function tabKey(t: TabInput): string {
  if (t.kind === 'note') return `note:${t.id}`
  if (t.kind === 'journal') return `journal:${t.date}__${t.uid}`
  return t.kind
}

export type GraphFilters = {
  memos: boolean
  journals: boolean
  isolated: boolean
  personColors: boolean
  relationLabels: boolean
}

export type Workspace = {
  store: MapStore
  user: Person
  model: MapModel
  /** 그래프에서 고른 노트 (탭을 열지 않고 사이드바만 바꾼다) */
  selectedId: string | null
  select: (id: string | null) => void
  /** 탭 열기. note는 지금 탭이 노트면 그 자리에서 바꾸고, newTab이면 새 탭 */
  open: (t: TabInput, opts?: { newTab?: boolean }) => void
  /** [[제목]]을 누르면: 있으면 열고, 없으면 만들어서 연다 */
  openTitle: (title: string) => void
  /** 저장소 작업을 돌리고 결과를 알려 준다. 성공하면 true */
  run: (job: () => Promise<void>, done?: string) => Promise<boolean>
  say: (text: string, tone?: 'info' | 'error') => void
  filters: GraphFilters
  setFilters: (f: GraphFilters) => void
  /** 구조 보기에서 '그래프에서 이것만 보기' */
  highlight: Set<string> | null
  setHighlight: (h: { ids: Set<string>; label: string } | null) => void
  openQuick: () => void
}

export const WorkspaceContext = createContext<Workspace | null>(null)

export function useWs(): Workspace {
  const ws = useContext(WorkspaceContext)
  if (!ws) throw new Error('WorkspaceContext가 없어요')
  return ws
}

/** 누가: '내가' 또는 '하늘님이' */
export function whoDid(p: Person, me: Person): string {
  return p.uid === me.uid ? '내가' : `${p.name}님이`
}
