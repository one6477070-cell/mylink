'use client'

import { useCallback, useEffect, useState } from 'react'
import { displayThought } from '@/lib/keyword'
import type { MapModel } from '@/lib/graph'
import { POST_KINDS } from '@/lib/entries'
import type { Person } from '@/lib/types'
import type { TabInput } from './context'

/**
 * '마지막으로 본 뒤 새로 생긴 것'. 칸마다 마지막으로 연 때를 이 브라우저에만 기억한다
 * (보는 사람의 화면 기록이라 저장소에 넣지 않는다. 서버 없이 지도에서 계산해서 무료 요금제로 된다)
 */
export type Section = 'notes' | 'journals' | 'feedback' | 'board' | 'calendar'
export const SECTIONS: Section[] = ['notes', 'journals', 'feedback', 'board', 'calendar']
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
    return { ...fresh, ...(JSON.parse(raw) as Partial<Seen>) }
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
  open: TabInput
}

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
  for (const e of model.events) {
    if (other(e.createdBy) && e.createdAt > t('calendar')) {
      out.push({ section: 'calendar', at: e.createdAt, who: e.createdBy, what: '새 일정', title: `${e.date.slice(5).replace('-', '.')} ${e.title}`, open: { kind: 'calendar' } })
    }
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
