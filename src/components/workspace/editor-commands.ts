import { cleanKeyword, keywordKey, matchesQuery } from '@/lib/keyword'
import type { MapModel } from '@/lib/graph'
import { allTags } from '@/lib/tags'

/*
 * 편집기 두 가지(바로 보기·마크다운 글자)가 같이 쓰는 것:
 * / 명령 목록, [[ 노트 고르기, # 태그 고르기, 휴대폰 도구 줄의 동작.
 * 넣는 글은 마크다운 그대로라 옵시디언에서 열어도 같다.
 */

/** 넣을 글 안에서 커서가 갈 자리 */
export const CARET = '⁣'

export type SlashItem = {
  id: string
  label: string
  /** 찾을 때 함께 맞춰 볼 말 */
  keys: string
  /** 줄 맨 앞에 들어가야 하는 것 (제목·목록·표…) */
  block: boolean
  /** 앞에 빈 줄이 있어야 하는 것 (표·코드·구분선: 글 바로 아래 ---는 제목이 되어 버린다) */
  gap?: boolean
  text: string
}

const today = () => {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export const SLASH_ITEMS: SlashItem[] = [
  { id: 'h1', label: '제목 1', keys: 'heading h1 큰제목', block: true, text: `# ${CARET}` },
  { id: 'h2', label: '제목 2', keys: 'heading h2 중간제목', block: true, text: `## ${CARET}` },
  { id: 'h3', label: '제목 3', keys: 'heading h3 작은제목', block: true, text: `### ${CARET}` },
  { id: 'ul', label: '목록', keys: 'list bullet 글머리', block: true, text: `- ${CARET}` },
  { id: 'ol', label: '번호 목록', keys: 'numbered ordered 숫자', block: true, text: `1. ${CARET}` },
  { id: 'task', label: '체크 목록', keys: 'todo task check 할일 체크박스', block: true, text: `- [ ] ${CARET}` },
  { id: 'quote', label: '인용', keys: 'quote blockquote 따옴', block: true, text: `> ${CARET}` },
  { id: 'table', gap: true, label: '표', keys: 'table 테이블', block: true, text: `| ${CARET}항목 | 내용 |\n| --- | --- |\n|  |  |` },
  { id: 'code', gap: true, label: '코드 블록', keys: 'code 코드', block: true, text: `\`\`\`\n${CARET}\n\`\`\`` },
  { id: 'hr', gap: true, label: '구분선', keys: 'divider hr line 줄', block: true, text: `---\n${CARET}` },
  { id: 'link', label: '노트 링크', keys: 'link wiki 링크 연결', block: false, text: `[[${CARET}` },
  { id: 'tag', label: '태그', keys: 'tag 해시', block: false, text: `#${CARET}` },
  { id: 'bold', label: '굵게', keys: 'bold strong 볼드', block: false, text: `**${CARET}**` },
  { id: 'mark', label: '형광펜', keys: 'highlight mark 강조 하이라이트', block: false, text: `==${CARET}==` },
  { id: 'italic', label: '기울임', keys: 'italic em 이탤릭', block: false, text: `*${CARET}*` },
  { id: 'strike', label: '취소선', keys: 'strike 지움', block: false, text: `~~${CARET}~~` },
  { id: 'date', label: '오늘 날짜', keys: 'date today 날짜 오늘', block: false, text: `${today()}${CARET}` },
]

export function slashOptions(query: string): SlashItem[] {
  const q = query.trim()
  if (!q) return SLASH_ITEMS
  return SLASH_ITEMS.filter((it) => matchesQuery(it.label, q) || matchesQuery(it.keys, q))
}

export type NoteOption = { title: string; isNew: boolean }

export function noteOptions(model: MapModel, query: string, max = 7): NoteOption[] {
  const q = query.trim()
  const notes: NoteOption[] = model.fragments
    .filter((f) => f.kind === 'keyword' && (!q || matchesQuery(f.text, q)))
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, max)
    .map((f) => ({ title: f.text, isNew: false }))
  if (q && keywordKey(q) && !model.byId.has(model.idOf(q))) notes.push({ title: cleanKeyword(q), isNew: true })
  return notes
}

export function tagOptions(model: MapModel, query: string, max = 8): { tag: string; count: number; isNew: boolean }[] {
  const q = query.trim().toLowerCase()
  const list = [...allTags(model)]
    .filter(([t]) => !q || t.toLowerCase().includes(q))
    .sort((a, b) => {
      const ap = a[0].toLowerCase().startsWith(q) ? 0 : 1
      const bp = b[0].toLowerCase().startsWith(q) ? 0 : 1
      return ap - bp || b[1] - a[1]
    })
    .slice(0, max)
    .map(([tag, count]) => ({ tag, count, isNew: false }))
  if (q && !list.some((x) => x.tag.toLowerCase() === q)) list.push({ tag: query.trim(), count: 0, isNew: true })
  return list
}

/** 커서 앞 글에서 지금 열 고르기 창: [[노트 / #태그 / /명령 */
export type Trigger = { type: 'note' | 'tag' | 'slash'; at: number; query: string }

export function findTrigger(before: string): Trigger | null {
  const lineStart = before.lastIndexOf('\n') + 1
  const line = before.slice(lineStart)
  const wiki = line.lastIndexOf('[[')
  if (wiki >= 0) {
    const query = line.slice(wiki + 2)
    if (!query.includes(']]') && query.length <= 40) return { type: 'note', at: lineStart + wiki, query }
  }
  // 코드 블록 안이 아닌지까지는 보지 않는다 (짧은 글이라 충분하다)
  const tag = /(^|[\s(])#([^\s#[\](){}'",.!?]{1,40})$/.exec(line)
  if (tag) return { type: 'tag', at: lineStart + tag.index + tag[1].length, query: tag[2] }
  const slash = /(^|\s)\/([^\s/]{0,12})$/.exec(line)
  if (slash) return { type: 'slash', at: lineStart + slash.index + slash[1].length, query: slash[2] }
  return null
}

/** 글 한 덩이를 넣은 뒤의 글과 커서 자리. block이면 줄 맨 앞에서 시작하게 줄을 바꾼다 */
export function placeText(doc: string, from: number, item: Pick<SlashItem, 'text' | 'block' | 'gap'>) {
  const lineStart = doc.lastIndexOf('\n', from - 1) + 1
  let lead = ''
  if (item.block && doc.slice(lineStart, from).trim() !== '') lead = item.gap ? '\n\n' : '\n'
  else if (item.gap && lineStart > 0) {
    // 바로 윗줄에 글이 있으면 빈 줄을 하나 둔다
    const prevStart = doc.lastIndexOf('\n', lineStart - 2) + 1
    if (doc.slice(prevStart, lineStart - 1).trim() !== '') lead = '\n'
  }
  const full = lead + item.text
  const caret = full.indexOf(CARET)
  const clean = full.replace(CARET, '')
  return { insert: clean, caret: from + (caret < 0 ? clean.length : caret) }
}

/** 줄 앞 표시(제목·목록·체크·인용)를 바꾼다. 같은 표시면 뗀다 */
const LINE_MARK = /^(#{1,6} |- \[[ xX]\] |[-*+] |\d+[.)] |> )/

export function toggleLinePrefix(line: string, prefix: string): { line: string; shift: number } {
  const m = LINE_MARK.exec(line)
  const old = m ? m[0] : ''
  if (old === prefix) return { line: line.slice(old.length), shift: -old.length }
  return { line: prefix + line.slice(old.length), shift: prefix.length - old.length }
}

/** 제목 단추: 없음 → ## → ### → 없음 */
export function nextHeading(line: string): string {
  const m = /^(#{1,6}) /.exec(line)
  if (!m) return '## '
  if (m[1].length === 2) return '### '
  return m[0] // 같은 표시 → 뗀다
}

/** 휴대폰 도구 줄·단축키가 쓰는 편집기 손잡이 */
export type EditorApi = {
  wrap: (before: string, after: string) => void
  linePrefix: (prefix: string | ((line: string) => string)) => void
  insert: (text: string) => void
  focus: () => void
  blur: () => void
}
