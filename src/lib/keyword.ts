/** 개념 노트 제목 (옵시디언 노트 이름을 가져와도 들어가게 넉넉히) */
export const KEYWORD_MAX = 60
export const THOUGHT_MAX = 500
/** 개념 노트 본문, 일지 본문 */
export const BODY_MAX = 5000

/** 화면에 보일 제목: 앞의 #과 겹친 공백만 정리한다 */
export function cleanKeyword(raw: string): string {
  return raw
    .normalize('NFC')
    .trim()
    .replace(/^#+/, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, KEYWORD_MAX)
}

/**
 * 같은 개념인지 가리는 기준값.
 * 띄어쓰기, 영문 대소문자, 앞의 #은 무시한다. ("빈 의자" = "빈의자")
 */
export function keywordKey(raw: string): string {
  return cleanKeyword(raw).replace(/\s/g, '').toLowerCase().replace(/\//g, '∕')
}

/** 개념 노트의 id. 같은 개념이면 누가 던져도 같은 id → 스터디 전체가 하나의 노트를 공유 */
export function keywordId(raw: string): string {
  return `k:${keywordKey(raw)}`
}

/** 연결의 id. 같은 사람이 같은 두 노트를 두 번 잇지 않도록 (두 노트 + 이은 사람) */
export function linkId(a: string, b: string, uid: string): string {
  const [x, y] = orderPair(a, b)
  return `${x}__${y}__${uid}`
}

export function orderPair(a: string, b: string): [string, string] {
  return a < b ? [a, b] : [b, a]
}

const WIKI = /\[\[([^[\]\n]+)\]\]/g
/** 옵시디언처럼 [[대상|보일 이름]], [[대상#제목]]도 읽는다 */
function parseWiki(inner: string): { target: string; label: string } {
  const [left, alias] = inner.split('|')
  const target = cleanKeyword(left.split('#')[0])
  return { target, label: alias?.trim() || target }
}

/** 글 속 [[링크]]가 가리키는 노트 제목 (중복 없이, 적힌 순서대로) */
export function findWikiLinks(text: string): string[] {
  const found = new Map<string, string>()
  for (const m of text.matchAll(WIKI)) {
    const { target } = parseWiki(m[1])
    const key = keywordKey(target)
    if (key && !found.has(key)) found.set(key, target)
  }
  return [...found.values()]
}

/** 제목을 바꾼 노트로 가는 [[링크]]를 새 이름으로 바꾼다. 별칭(|)과 제목(#)은 그대로 둔다 */
export function renameWikiLinks(text: string, oldTitle: string, newTitle: string): string {
  const from = keywordKey(oldTitle)
  return text.replace(WIKI, (all, inner: string) => {
    const bar = inner.indexOf('|')
    const left = bar < 0 ? inner : inner.slice(0, bar)
    const rest = bar < 0 ? '' : inner.slice(bar)
    const hash = left.indexOf('#')
    const target = hash < 0 ? left : left.slice(0, hash)
    if (keywordKey(target) !== from) return all
    return `[[${newTitle}${hash < 0 ? '' : left.slice(hash)}${rest}]]`
  })
}

/** 글 속 #태그 (옵시디언처럼 띄어쓰기 앞에서 끊긴다. ## 제목은 태그가 아니다) */
export function findTags(text: string): string[] {
  const found = new Set<string>()
  for (const m of text.matchAll(/(?:^|[\s(])#([\p{L}\p{N}_/-]*[\p{L}_][\p{L}\p{N}_/-]*)/gu)) found.add(m[1])
  return [...found]
}

/** 화면에 보일 메모 글: [[ ]] 표시만 걷어 낸다 */
export function displayThought(text: string): string {
  return text.replace(WIKI, (_, inner: string) => parseWiki(inner).label)
}

export type TextPart = { type: 'text'; text: string } | { type: 'link'; label: string; target: string; id: string }

/** 한 줄을 글과 [[링크]]로 나눈다. 화면에서 링크만 눌리게 그리려고 쓴다 */
export function splitLinks(text: string): TextPart[] {
  const parts: TextPart[] = []
  let last = 0
  for (const m of text.matchAll(WIKI)) {
    const at = m.index ?? 0
    if (at > last) parts.push({ type: 'text', text: text.slice(last, at) })
    const { target, label } = parseWiki(m[1])
    if (keywordKey(target)) parts.push({ type: 'link', label, target, id: keywordId(target) })
    else parts.push({ type: 'text', text: m[0] })
    last = at + m[0].length
  }
  if (last < text.length) parts.push({ type: 'text', text: text.slice(last) })
  return parts
}

/** 찾기용: 띄어쓰기·대소문자 무시 */
export function matchesQuery(text: string, query: string): boolean {
  const q = query.normalize('NFC').replace(/\s/g, '').toLowerCase()
  if (!q) return false
  return text.normalize('NFC').replace(/\s/g, '').toLowerCase().includes(q)
}

/**
 * 링크되지 않은 언급: 글 안에 제목이 [[ ]] 없이 나온 곳의 앞뒤 문장.
 * 제목이 두 글자 미만이면 너무 흔해서 찾지 않는다.
 */
export function unlinkedSnippet(text: string, title: string): string | null {
  if (title.length < 2) return null
  const plain = text.replace(WIKI, (s) => ' '.repeat(s.length))
  const at = plain.indexOf(title)
  if (at < 0) return null
  const from = Math.max(0, at - 24)
  const to = Math.min(text.length, at + title.length + 24)
  return `${from > 0 ? '…' : ''}${text.slice(from, to).replace(/\s+/g, ' ')}${to < text.length ? '…' : ''}`
}

/** 본문 글자 수와 단어 수 (상태 표시줄) */
export function countText(text: string): { words: number; chars: number } {
  const t = text.trim()
  return { words: t ? t.split(/\s+/).length : 0, chars: t.replace(/\s/g, '').length }
}
