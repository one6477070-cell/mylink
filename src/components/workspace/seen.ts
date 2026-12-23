'use client'

import { useCallback, useEffect, useState } from 'react'
import { displayThought } from '@/lib/keyword'
import type { MapModel } from '@/lib/graph'
import { POST_KINDS } from '@/lib/entries'
import { APP_UPDATES } from '@/lib/updates'
import type { Person } from '@/lib/types'
import type { TabInput } from './context'

/**
 * '마지막으로 본 뒤 새로 생긴 것'. 칸마다 마지막으로 연 때를 이 브라우저에만 기억한다
 * (보는 사람의 화면 기록이라 저장소에 넣지 않는다. 서버 없이 지도에서 계산해서 무료 요금제로 된다)
 */
export type Section = 'notes' | 'journals' | 'feedback' | 'board' | 'calendar' | 'manual' | 'updates'
export const SECTIONS: Section[] = ['notes', 'journals', 'feedback', 'board', 'calendar', 'manual', 'updates']
export type Seen = Record<Section, number>

const key = (uid: string) => `yeongyeol-jido:seen:v1:${uid}`

function load(uid: string): Seen {
  const now = Date.now()
  const fresh = Object.fromEntries(SECTIONS.map((s) => [s, now])) as Seen
  try {
    const raw = window.localStorage.getItem(key(uid))
    // 처음 들어온 사람에게 지금까지 쌓인 모든 것을 '새것'으로 보이지 않게, 처음 연 때부터 센다
    if (!raw) {
      window.localStorage.setItem(key(uid), JSON.stringify(fresh))
      return fresh
    }
    // 업데이트 소식이 생기기 전부터 쓰던 사람은 아직 하나도 못 본 것으로 친다
    return { ...fresh, updates: 0, ...(JSON.parse(raw) as Partial<Seen>) }
  } catch {
    return fresh
  }
}

/**
 * seen: 칸마다 마지막으로 본 때. since: 이번에 칸을 열기 직전의 seen (그 칸 안에서 '새' 표시를 남겨 두려고)
 * mark(칸): 지금 봤다고 적는다
 */
export function useSeen(uid: string) {
  const [seen, setSeen] = useState<Seen>(() => load(uid))
  const [since, setSince] = useState<Seen>(seen)
  useEffect(() => {
    try {
      window.localStorage.setItem(key(uid), JSON.stringify(seen))
    } catch {
      // 저장 공간이 막혀도 화면은 그대로
    }
  }, [uid, seen])
  const mark = useCallback((sections: Section[]) => {
    const now = Date.now()
    setSeen((old) => {
      setSince((s) => ({ ...s, ...Object.fromEntries(sections.map((x) => [x, old[x]])) }))
      return { ...old, ...Object.fromEntries(sections.map((x) => [x, now])) }
    })
  }, [])
  return { seen, since, mark }
}

/** 새 소식 한 줄 */
export type NewsItem = {
  section: Section
  at: number
  who: Person
  /** '새 개념', '고친 개념', '피드백', '답글' 같은 짧은 말 */
  what: string
  title: string
  /** 누르면 열 탭. 업데이트 소식은 화면 설정을 연다 */
  open: TabInput | { kind: 'settings' }
}

/** 업데이트 소식을 전하는 이름 (사람이 아니다) */
const APP: Person = { uid: 'app', name: '연결 지도' }

/** 다른 사람이 after 뒤에 한 일 (새것부터). 내 것은 빼고 */
export function newsSince(model: MapModel, me: string, after: Seen | ((s: Section) => number)): NewsItem[] {
  const t = typeof after === 'function' ? after : (s: Section) => after[s]
  const out: NewsItem[] = []
  const other = (p: Person) => p.uid !== me
  for (const f of model.fragments) {
    if (other(f.createdBy) && f.createdAt > t('notes')) {
      out.push({ section: 'notes', at: f.createdAt, who: f.createdBy, what: f.kind === 'keyword' ? '새 개념' : '새 메모', title: f.kind === 'keyword' ? f.text : displayThought(f.text).slice(0, 40), open: { kind: 'note', id: f.id } })
    } else if (f.kind === 'keyword' && f.updatedBy && other(f.updatedBy) && f.updatedAt > t('notes')) {
      out.push({ section: 'notes', at: f.updatedAt, who: f.updatedBy, what: '고친 개념', title: f.text, open: { kind: 'note', id: f.id } })
    }
  }
  for (const j of model.journals) {
    if (other(j.createdBy) && j.updatedAt > t('journals')) {
      out.push({ section: 'journals', at: j.updatedAt, who: j.createdBy, what: '훈련 일지', title: `${j.date.slice(5).replace('-', '.')} 일지`, open: { kind: 'journal', date: j.date, uid: j.createdBy.uid } })
    }
  }
  for (const x of model.feedback) {
    if (other(x.createdBy) && x.createdAt > t('feedback')) {
      out.push({ section: 'feedback', at: x.createdAt, who: x.createdBy, what: x.to.uid === me ? '나에게 온 피드백' : `${x.to.name}님에게 피드백`, title: displayThought(x.body).slice(0, 40), open: { kind: 'feedback', uid: x.to.uid === me ? me : null } })
    }
  }
  for (const p of model.posts) {
    if (other(p.createdBy) && p.createdAt > t('board')) {
      out.push({ section: 'board', at: p.createdAt, who: p.createdBy, what: POST_KINDS[p.kind].label, title: p.title, open: { kind: 'board' } })
    }
  }
  for (const r of model.replies) {
    const section: Section = r.target === 'post' ? 'board' : 'feedback'
    if (!other(r.createdBy) || r.createdAt <= t(section)) continue
    const title = r.target === 'post' ? (model.postById.get(r.targetId)?.title ?? '') : '피드백'
    out.push({ section, at: r.createdAt, who: r.createdBy, what: '답글', title: `${title}: ${r.body}`.slice(0, 60), open: r.target === 'post' ? { kind: 'board' } : { kind: 'feedback' } })
  }
  // 매뉴얼은 내가 고친 것도 남긴다 (모두 읽고 공유해야 하는 글이라. 사용자 요청 2026-12-13). 새 표시·점은 남이 고친 것만
  const m = model.manual
  if (m?.updatedBy && m.updatedAt > t('manual')) {
    const mine = m.updatedBy.uid === me
    const seenBody = lastSeenManual(me)
    const last = myLastChange(me)
    const title = mine
      ? last && last.after === m.body
        ? changeSummary(last.before, last.after)
        : '스터디 매뉴얼'
      : seenBody === null || seenBody === m.body
        ? '스터디 매뉴얼'
        : changeSummary(seenBody, m.body)
    out.push({ section: 'manual', at: m.updatedAt, who: m.updatedBy, what: mine ? '내가 고친 매뉴얼' : '고친 매뉴얼', title, open: { kind: 'manual' } })
  }
  for (const e of model.events) {
    if (other(e.createdBy) && e.createdAt > t('calendar')) {
      out.push({ section: 'calendar', at: e.createdAt, who: e.createdBy, what: '새 일정', title: `${e.date.slice(5).replace('-', '.')} ${e.title}`, open: { kind: 'calendar' } })
    }
  }
  for (const u of APP_UPDATES) {
    if (u.at > t('updates')) out.push({ section: 'updates', at: u.at, who: APP, what: '업데이트', title: `${u.title}. ${u.hint}`, open: { kind: 'settings' } })
  }
  return out.sort((a, b) => b.at - a.at)
}

/** 칸마다 새것 수 */
export function newCounts(items: NewItemLike[]): Record<Section, number> {
  const c = Object.fromEntries(SECTIONS.map((s) => [s, 0])) as Record<Section, number>
  for (const i of items) c[i.section] += 1
  return c
}
type NewItemLike = { section: Section }

/*
 * 매뉴얼 고친 곳: 이 사람이 마지막으로 본 매뉴얼 글을 이 브라우저에 두고, 지금 글과 줄 단위로 견준다.
 * (서버 없이, 보는 사람마다 '내가 본 뒤 바뀐 곳'을 보여 준다)
 */
const manualKey = (uid: string) => `yeongyeol-jido:manual-seen:v1:${uid}`

export function lastSeenManual(uid: string): string | null {
  try {
    return window.localStorage.getItem(manualKey(uid))
  } catch {
    return null
  }
}

export function rememberManual(uid: string, body: string) {
  try {
    window.localStorage.setItem(manualKey(uid), body)
  } catch {
    // 저장 공간이 막혀도 화면은 그대로
  }
}

export type DiffLine = { op: 'same' | 'add' | 'del'; text: string }

/** 줄 단위 비교 (가장 긴 공통 부분). 매뉴얼은 짧아서 이걸로 충분하다 */
export function diffLines(before: string, after: string): DiffLine[] {
  const a = before.replace(/\r/g, '').split('\n')
  const b = after.replace(/\r/g, '').split('\n')
  if (a.length * b.length > 1_000_000) return [...a.map((text) => ({ op: 'del' as const, text })), ...b.map((text) => ({ op: 'add' as const, text }))]
  const n = a.length
  const m = b.length
  const L: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0))
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1])
  const out: DiffLine[] = []
  let i = 0
  let j = 0
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      out.push({ op: 'same', text: a[i] })
      i++
      j++
    } else if (L[i + 1][j] >= L[i][j + 1]) out.push({ op: 'del', text: a[i++] })
    else out.push({ op: 'add', text: b[j++] })
  }
  while (i < n) out.push({ op: 'del', text: a[i++] })
  while (j < m) out.push({ op: 'add', text: b[j++] })
  return out
}

/** '## 출석 외 2곳 · 3줄 더함, 1줄 뺌' 같은 한 줄 요약 */
export function changeSummary(before: string, after: string): string {
  const d = diffLines(before, after)
  const added = d.filter((x) => x.op === 'add' && x.text.trim()).length
  const removed = d.filter((x) => x.op === 'del' && x.text.trim()).length
  // 바뀐 줄이 속한 제목들
  const heads: string[] = []
  let head = '맨 위'
  for (const x of d) {
    const h = /^#{1,6}\s+(.*)$/.exec(x.text)
    if (h && x.op !== 'del') head = h[1].trim()
    if (x.op !== 'same' && x.text.trim() && !heads.includes(head)) heads.push(head)
  }
  const where = heads.length === 0 ? '' : heads.length === 1 ? `‘${heads[0]}’` : `‘${heads[0]}’ 외 ${heads.length - 1}곳`
  const count = [added && `${added}줄 더함`, removed && `${removed}줄 뺌`].filter(Boolean).join(', ')
  return [where, count].filter(Boolean).join(' · ') || '띄어쓰기·빈 줄만 바뀜'
}

/** 내가 마지막으로 고친 매뉴얼: 고치기 전과 뒤 (내가 고친 곳을 새 소식·매뉴얼 위에 보여 준다) */
export type ManualEdit = { before: string; after: string; at: number }
const mineKey = (uid: string) => `yeongyeol-jido:manual-mine:v1:${uid}`

export function myLastChange(uid: string): ManualEdit | null {
  try {
    const raw = window.localStorage.getItem(mineKey(uid))
    return raw ? (JSON.parse(raw) as ManualEdit) : null
  } catch {
    return null
  }
}

export function rememberMyChange(uid: string, e: ManualEdit) {
  try {
    window.localStorage.setItem(mineKey(uid), JSON.stringify(e))
  } catch {
    // 저장 공간이 막혀도 화면은 그대로
  }
}

/** 지금 글에서 바뀐 줄 번호(0부터). 뺀 줄은 그 바로 앞 줄로 친다 */
export function changedLines(before: string, after: string): Set<number> {
  const out = new Set<number>()
  const lines = after.split('\n')
  let j = 0
  let added = false // 이번 바뀐 덩어리에 새로 쓴 줄이 있었나
  let removed = false // 지우기만 한 줄이 있었나
  const close = () => {
    // 지우기만 했으면 그 자리 바로 위의 글 줄에 표시한다
    if (removed && !added) {
      let k = j - 1
      while (k > 0 && !lines[k]?.trim()) k--
      out.add(Math.max(0, k))
    }
    added = removed = false
  }
  for (const l of diffLines(before, after)) {
    if (l.op === 'same') {
      close()
      j++
    } else if (l.op === 'add') {
      if (l.text.trim()) {
        out.add(j)
        added = true
      }
      j++
    } else if (l.text.trim()) removed = true
  }
  close()
  return out
}
