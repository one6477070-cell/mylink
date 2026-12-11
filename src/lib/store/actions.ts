import { cleanKeyword, findWikiLinks, keywordId, keywordKey } from '../keyword'
import type { Fragment, FragmentKind, Journal, Link, Person } from '../types'
import { DEMO_USER, type DemoState } from './seed'
import type { MapStore } from './types'

/**
 * 노트 던지기.
 * - 개념: 같은 개념이 있으면 그 노트로 모인다.
 * - 메모: 메모 안의 [[개념]]을 찾아, 그 개념 노트와 자동으로 잇는다.
 */
export async function throwFragment(
  store: MapStore,
  user: Person,
  kind: FragmentKind,
  text: string,
): Promise<string> {
  if (kind === 'keyword') return store.addKeyword(user, text, { asThrower: true })

  const id = await store.addThought(user, text)
  for (const label of findWikiLinks(text)) {
    const keyword = await store.addKeyword(user, label, { asThrower: false })
    await store.connect(user, id, keyword)
  }
  return id
}

export type ImportFile = { name: string; text: string }

/**
 * 옵시디언 노트(.md) 가져오기: 파일 이름 = 개념, 내용 = 본문.
 * 앞의 속성(--- … ---)은 걷어 내고, [[링크]]·#태그는 그대로 둔다.
 * 이미 있는 개념이면 본문이 비어 있을 때만 채운다 (남의 글을 덮지 않는다).
 */
export async function importMarkdown(
  store: MapStore,
  user: Person,
  files: ImportFile[],
  existingBody: (id: string) => string | null,
  onProgress?: (done: number) => void,
): Promise<{ created: number; filled: number; skipped: number }> {
  let created = 0
  let filled = 0
  let skipped = 0
  for (const [i, f] of files.entries()) {
    const title = cleanKeyword(f.name.replace(/\.md$/i, ''))
    if (!keywordKey(title)) {
      skipped++
      continue
    }
    const body = f.text.replace(/^﻿?---\n[\s\S]*?\n---\n?/, '').trim()
    const before = existingBody(keywordId(title))
    const id = await store.addKeyword(user, title, { asThrower: true })
    if (before === null) created++
    if (body && !before) {
      await store.updateBody(user, id, body)
      if (before !== null) filled++
    } else if (before) skipped++
    onProgress?.(i + 1)
  }
  return { created, filled, skipped }
}

/** 체험 지도에서 팀으로 옮길 후보: 예시 지도와 다른 것만 */
export type DemoCarry = {
  notes: Fragment[]
  memos: Fragment[]
  links: Link[]
  journals: Journal[]
}

/**
 * 체험 지도(이 브라우저)에서 내가 쓴 것을 골라낸다.
 * 예시 지도에 처음부터 있던 노트·선·일지는 본문까지 같으면 뺀다 (고친 예시 노트는 옮긴다).
 */
export function demoCarry(state: DemoState, seed: DemoState): DemoCarry {
  const notes = Object.values(state.fragments).filter((f) => {
    const s = seed.fragments[f.id]
    if (!s) return true
    return f.body !== s.body
  })
  const memos = notes.filter((f) => f.kind === 'thought')
  const keywords = notes.filter((f) => f.kind === 'keyword')
  const carried = new Set(notes.map((f) => f.id))
  const links = Object.values(state.links).filter((l) => !seed.links[l.id] && (carried.has(l.a) || carried.has(l.b)))
  // 일지는 체험 모드의 '나'가 쓴 것만
  const journals = Object.values(state.journals).filter(
    (j) => j.createdBy.uid === DEMO_USER.uid && (!seed.journals[j.id] || seed.journals[j.id].body !== j.body),
  )
  return { notes: keywords, memos, links, journals }
}

/**
 * 고른 것을 팀 지도로 옮긴다. 나(user)의 이름으로 던지고 잇는다.
 * - 개념: 팀에 같은 개념이 있으면 그 노트로 모이고, 팀 본문이 비어 있을 때만 본문을 채운다 (남의 글을 덮지 않는다)
 * - 메모: 새 메모로 만든다
 * - 선: 두 끝이 모두 팀 지도에 있으면 같은 관계로 잇는다
 * - 일지: 그날 내 일지가 없을 때만
 */
export async function carryToTeam(
  store: MapStore,
  user: Person,
  carry: DemoCarry,
  demoFragments: Record<string, Fragment>,
  team: { body: (id: string) => string | null; hasJournal: (date: string) => boolean },
  onProgress?: (done: number, total: number) => void,
): Promise<{ notes: number; memos: number; links: number; journals: number }> {
  const total = carry.notes.length + carry.memos.length + carry.links.length + carry.journals.length
  let done = 0
  const tick = () => onProgress?.(++done, total)
  const idMap = new Map<string, string>()
  const result = { notes: 0, memos: 0, links: 0, journals: 0 }

  for (const f of carry.notes) {
    const before = team.body(keywordId(f.text))
    const id = await store.addKeyword(user, f.text, { asThrower: true })
    idMap.set(f.id, id)
    if (f.body.trim() && !before) await store.updateBody(user, id, f.body)
    result.notes++
    tick()
  }
  for (const m of carry.memos) {
    idMap.set(m.id, await store.addThought(user, m.text))
    result.memos++
    tick()
  }
  // 선의 다른 끝이 옮기지 않은 개념이면 같은 이름으로 팀 지도에서 찾거나 던진다
  const resolve = async (id: string) => {
    const known = idMap.get(id)
    if (known) return known
    const f = demoFragments[id]
    if (!f || f.kind !== 'keyword') return null
    const made = await store.addKeyword(user, f.text, { asThrower: false })
    idMap.set(id, made)
    return made
  }
  for (const l of carry.links) {
    const a = await resolve(l.a)
    const b = await resolve(l.b)
    if (a && b && a !== b) {
      const from = l.from === l.b ? b : a
      await store.connect(user, from, from === a ? b : a, l.rel)
      result.links++
    }
    tick()
  }
  for (const j of carry.journals) {
    if (!team.hasJournal(j.date)) {
      await store.saveJournal(user, j.date, j.body)
      result.journals++
    }
    tick()
  }
  return result
}
