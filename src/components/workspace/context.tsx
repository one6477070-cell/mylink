'use client'

import { createContext, useContext } from 'react'
import type { MapModel } from '@/lib/graph'
import type { MapStore } from '@/lib/store/types'
import type { Settings } from '@/lib/settings'
import type { Person } from '@/lib/types'
import type { NewsItem, Seen } from './seen'

/** 가운데 탭. 맨 앞 '그래프'는 닫을 수 없다 */
export type Tab =
  | { key: 'graph'; kind: 'graph' }
  | { key: 'today'; kind: 'today' }
  /** edit: 열자마자 고치기 (새 노트를 만든 뒤) */
  | { key: string; kind: 'note'; id: string; edit?: boolean }
  /** 새 노트 쓰기 화면 (옵시디언 새 노트처럼). n: 누를 때마다 새 판 */
  | { key: 'new'; kind: 'new'; note: 'keyword' | 'thought'; n: number }
  | { key: 'structure'; kind: 'structure' }
  | { key: 'calendar'; kind: 'calendar'; date?: string }
  | { key: string; kind: 'journal'; date: string; uid: string }
  | { key: 'feedback'; kind: 'feedback'; uid: string | null }
  | { key: 'board'; kind: 'board' }
  | { key: 'manual'; kind: 'manual'; jump?: number }
  | { key: string; kind: 'actor'; uid: string }
  | { key: 'activity'; kind: 'activity' }
  | { key: string; kind: 'tag'; tag: string }

export type TabInput =
  | { kind: 'graph' }
  /** 오늘: 휴대폰 첫 화면 (오늘 일정·훈련, 내 일지, 새 피드백, 매뉴얼 바뀐 곳) */
  | { kind: 'today' }
  | { kind: 'note'; id: string; edit?: boolean }
  /** 새 노트 쓰기 화면: 개념 노트 또는 메모 */
  | { kind: 'new'; note?: 'keyword' | 'thought'; n?: number }
  | { kind: 'structure' }
  /** date: 그날을 골라 둔 채로 연다 (노트의 '이 훈련을 하는 날'에서) */
  | { kind: 'calendar'; date?: string }
  | { kind: 'journal'; date: string; uid: string }
  /** 피드백 보관함. uid를 주면 그 사람에게 온 피드백으로 걸러 연다 */
  | { kind: 'feedback'; uid?: string | null }
  | { kind: 'board' }
  /** jump: 연 때(ms). 있으면 바뀐 곳으로 바로 내려간다 (새 소식에서) */
  | { kind: 'manual'; jump?: number }
  | { kind: 'actor'; uid: string }
  /** 새 소식: 마지막으로 본 뒤 다른 사람이 한 것 */
  | { kind: 'activity' }
  /** 태그 모아 보기: 이 태그(와 그 아래 태그)가 붙은 글 */
  | { kind: 'tag'; tag: string }

/** '이 훈련에 피드백 남기기'에서 보관함 입력을 미리 채울 값 */
export type FeedbackPreset = { date: string; to?: Person; eventId?: string | null }

export function tabKey(t: TabInput): string {
  if (t.kind === 'note') return `note:${t.id}`
  if (t.kind === 'journal') return `journal:${t.date}__${t.uid}`
  if (t.kind === 'actor') return `actor:${t.uid}`
  if (t.kind === 'tag') return `tag:${t.tag}`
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
  /** 지우기: 휴지통에 넣고 '지웠어요 · 되돌리기' 알림을 띄운다 */
  remove: (job: () => Promise<string>, done: string) => Promise<boolean>
  /** 휴지통 열기 */
  openTrash: () => void
  filters: GraphFilters
  setFilters: (f: GraphFilters) => void
  /** 구조 보기에서 '그래프에서 이것만 보기' */
  highlight: Set<string> | null
  setHighlight: (h: { ids: Set<string>; label: string } | null) => void
  openQuick: () => void
  /** 피드백 보관함을 열고 입력을 미리 채운다 */
  composeFeedback: (preset: FeedbackPreset) => void
  feedbackPreset: FeedbackPreset | null
  /** 일지·피드백을 최근 것만 받았을 때: 전부 불러오기 */
  loadAll: (() => void) | null
  /** 마지막으로 본 뒤 다른 사람이 한 것 (새것부터) */
  news: NewsItem[]
  /** 칸을 이번에 열기 직전에 마지막으로 본 때: 칸 안의 '새' 표시 기준 */
  since: Seen
  /** 칸을 봤다고 적는다 (매뉴얼은 '다 읽었어요'를 눌렀을 때) */
  markSeen: (sections: (keyof Seen)[]) => void
  /** 이름 바꾸기 창 열기 */
  openName: () => void
  /** 멤버 관리 창 열기 */
  openMembers: () => void
  /** 내 화면 설정 (계정별) */
  settings: Settings
  updateSettings: (patch: Partial<Settings> | ((old: Settings) => Settings)) => void
  /** 화면 설정 창 열기. tab을 주면 그 칸으로 */
  openSettings: (tab?: SettingsTab) => void
  /** 명령 찾기 (⌘P) 열기 */
  openPalette: () => void
  /** 이 명령의 단축키 ('Mod+O' 꼴, 없으면 빈 글자) */
  hotkey: (commandId: string) => string
  /** 바로 쓰기 창 열기 (휴대폰 +): 일지·피드백·메모 */
  /** 새 노트 쓰기 화면 열기 (개념 노트 또는 메모) */
  newNote: (note?: 'keyword' | 'thought') => void
  /** 휴대폰 크기(767px 이하)인지 */
  narrow: boolean
  /** 노트를 왼쪽 위 '고정'에 넣거나 뺀다 */
  togglePin: (id: string) => void
}


export type SettingsTab = 'view' | 'ribbon' | 'mobile' | 'hotkeys' | 'push'

/** 다른 사람이 쓴 것 중 칸을 열기 전에 못 본 것인지 */
export function isNew(ws: Workspace, section: keyof Seen, by: Person, at: number): boolean {
  return by.uid !== ws.user.uid && at > ws.since[section]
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
