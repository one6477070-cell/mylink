import { cleanKeyword, findWikiLinks, keywordId, keywordKey } from '../keyword'
import type { FragmentKind, Person } from '../types'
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
