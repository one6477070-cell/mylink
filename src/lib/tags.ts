import { findTags } from './keyword'
import type { MapModel } from './graph'

/*
 * 태그 (옵시디언식): #연기론/스타니슬랍스키 처럼 / 로 겹쳐 쓴다.
 * 대소문자는 가리지 않는다. 위 태그(#연기론)로 찾으면 아래 태그 글도 함께 나온다.
 */

export const tagKey = (t: string) => t.toLowerCase()

/** 이 글의 태그 중 query(와 그 아래)에 드는 것이 있는지 */
export function hasTag(text: string, query: string): boolean {
  const q = tagKey(query)
  return findTags(text).some((t) => {
    const k = tagKey(t)
    return k === q || k.startsWith(`${q}/`)
  })
}

/** 스터디 전체(노트·메모·일지·피드백·이야기거리·배우 페이지·매뉴얼)에서 쓴 태그와 쓴 횟수 */
export function allTags(m: MapModel): Map<string, number> {
  const count = new Map<string, number>()
  // 같은 태그를 대소문자만 다르게 쓴 경우 처음 본 모양으로 묶는다
  const shape = new Map<string, string>()
  const add = (text: string | undefined) => {
    if (!text) return
    for (const t of findTags(text)) {
      const k = tagKey(t)
      if (!shape.has(k)) shape.set(k, t)
      const name = shape.get(k)!
      count.set(name, (count.get(name) ?? 0) + 1)
    }
  }
  for (const f of m.fragments) add(f.kind === 'keyword' ? f.body : f.text)
  for (const j of m.journals) add(j.body)
  for (const x of m.feedback) add(x.body)
  for (const p of m.posts) add(p.body)
  for (const p of m.profileOf.values()) add(p.body)
  add(m.manual?.body)
  return count
}

export type TagNode = { name: string; path: string; count: number; total: number; children: TagNode[] }

/** #a/b/c 를 a → b → c 나무로. count = 그 태그 자체, total = 아래 태그까지 */
export function tagTree(counts: Map<string, number>): TagNode[] {
  const root: TagNode = { name: '', path: '', count: 0, total: 0, children: [] }
  for (const [tag, n] of counts) {
    let node = root
    const parts = tag.split('/').filter(Boolean)
    parts.forEach((part, i) => {
      const path = parts.slice(0, i + 1).join('/')
      let child = node.children.find((c) => tagKey(c.path) === tagKey(path))
      if (!child) {
        child = { name: part, path, count: 0, total: 0, children: [] }
        node.children.push(child)
      }
      child.total += n
      if (i === parts.length - 1) child.count += n
      node = child
    })
  }
  const sort = (ns: TagNode[]) => {
    ns.sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, 'ko'))
    ns.forEach((n) => sort(n.children))
  }
  sort(root.children)
  return root.children
}
