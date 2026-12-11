'use client'

import { Fragment as F, type ReactNode } from 'react'
import { displayThought, keywordId, keywordKey } from '@/lib/keyword'
import { cn } from '@/lib/utils'

/*
 * 노트 본문 읽기 모드: 옵시디언에서 자주 쓰는 마크다운만 그린다.
 * 제목(#), 목록(- 1.), 인용(>), 구분선(---), **굵게**, *기울임*, `코드`, ==형광펜==, [[링크]], #태그
 * HTML은 그리지 않는다 (글자 그대로 보인다).
 */

type Props = {
  text: string
  exists: (id: string) => boolean
  onLink: (target: string, id: string) => void
  onTag?: (tag: string) => void
}

type Block =
  | { type: 'h'; level: number; text: string }
  | { type: 'hr' }
  | { type: 'quote'; lines: string[] }
  | { type: 'list'; ordered: boolean; items: { depth: number; text: string; checked: boolean | null }[] }
  | { type: 'p'; lines: string[] }

function parseBlocks(text: string): Block[] {
  const blocks: Block[] = []
  const lines = text.replace(/\r/g, '').split('\n')
  let i = 0
  while (i < lines.length) {
    const line = lines[i]
    if (!line.trim()) {
      i++
      continue
    }
    const h = line.match(/^(#{1,6})\s+(.*)$/)
    if (h) {
      blocks.push({ type: 'h', level: h[1].length, text: h[2] })
      i++
      continue
    }
    if (/^\s*(-{3,}|\*{3,})\s*$/.test(line)) {
      blocks.push({ type: 'hr' })
      i++
      continue
    }
    if (/^\s*>/.test(line)) {
      const q: string[] = []
      while (i < lines.length && /^\s*>/.test(lines[i])) q.push(lines[i++].replace(/^\s*>\s?/, ''))
      blocks.push({ type: 'quote', lines: q })
      continue
    }
    const li = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/
    if (li.test(line)) {
      const ordered = /^\s*\d/.test(line)
      const items: { depth: number; text: string; checked: boolean | null }[] = []
      while (i < lines.length && li.test(lines[i])) {
        const m = lines[i].match(li)!
        const task = m[3].match(/^\[( |x|X)\]\s+(.*)$/)
        items.push({
          depth: Math.floor(m[1].replace(/\t/g, '    ').length / 2),
          text: task ? task[2] : m[3],
          checked: task ? task[1] !== ' ' : null,
        })
        i++
      }
      blocks.push({ type: 'list', ordered, items })
      continue
    }
    const p: string[] = []
    while (i < lines.length && lines[i].trim() && !/^(#{1,6}\s|\s*>|\s*([-*+]|\d+[.)])\s)/.test(lines[i])) p.push(lines[i++])
    blocks.push({ type: 'p', lines: p })
  }
  return blocks
}

const INLINE = /\[\[([^[\]\n]+)\]\]|\*\*([^*\n]+)\*\*|`([^`\n]+)`|\*([^*\n]+)\*|(^|[\s(])#([\p{L}\p{N}_/-]*[\p{L}_][\p{L}\p{N}_/-]*)|==([^=\n]+)==/gu

function Inline({ text, exists, onLink, onTag }: Props): ReactNode {
  const out: ReactNode[] = []
  let last = 0
  let k = 0
  for (const m of text.matchAll(INLINE)) {
    const at = m.index ?? 0
    // 태그 앞의 띄어쓰기는 글자로 남긴다
    const lead = m[5] ?? ''
    if (at + lead.length > last) out.push(text.slice(last, at + lead.length))
    if (m[1]) {
      const [left, alias] = m[1].split('|')
      const target = left.split('#')[0].trim()
      const label = alias?.trim() || left.trim()
      if (!keywordKey(target)) out.push(m[0])
      else {
        const id = keywordId(target)
        const ok = exists(id)
        out.push(
          <button
            key={k++}
            type="button"
            onClick={() => onLink(target, id)}
            data-preview={ok ? id : undefined}
            title={ok ? undefined : `${target}: 아직 없는 노트예요. 누르면 만들어요`}
            className={cn(
              'rounded-sm font-medium text-accent decoration-accent/40 underline-offset-[3px] hover:underline',
              !ok && 'text-accent/60 underline decoration-dashed',
            )}
          >
            {label}
          </button>,
        )
      }
    } else if (m[2]) out.push(<strong key={k++}>{m[2]}</strong>)
    else if (m[3]) out.push(<code key={k++}>{m[3]}</code>)
    else if (m[4]) out.push(<em key={k++}>{m[4]}</em>)
    else if (m[7]) {
      // 옵시디언의 ==형광펜==
      out.push(
        <mark key={k++}>
          <Inline text={m[7]} exists={exists} onLink={onLink} onTag={onTag} />
        </mark>,
      )
    }
    else if (m[6]) {
      out.push(
        <button
          key={k++}
          type="button"
          onClick={() => onTag?.(m[6])}
          className="rounded-full bg-accent-soft px-1.5 py-px text-[0.85em] font-medium text-accent hover:brightness-95"
        >
          #{m[6]}
        </button>,
      )
    }
    last = at + m[0].length
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}

/** 목차: 본문의 제목(#)들. n은 Markdown이 그린 제목의 data-h와 같다 */
export function outlineOf(text: string): { n: number; level: number; text: string }[] {
  return parseBlocks(text)
    .filter((b): b is Extract<Block, { type: 'h' }> => b.type === 'h')
    .map((b, n) => ({
      n,
      level: b.level,
      text: displayThought(b.text).replace(/\*\*|==|`/g, '').replace(/(^|\s)#(?=\S)/g, '$1').trim(),
    }))
}

export function Markdown(props: Props) {
  const blocks = parseBlocks(props.text)
  const inline = (t: string) => <Inline {...props} text={t} />
  let heading = 0
  return (
    <div className="prose-note">
      {blocks.map((b, i) => {
        if (b.type === 'h') {
          const Tag = (`h${Math.min(b.level, 3)}` as 'h1' | 'h2' | 'h3')
          return (
            <Tag key={i} data-h={heading++} className="scroll-mt-4">
              {inline(b.text)}
            </Tag>
          )
        }
        if (b.type === 'hr') return <hr key={i} />
        if (b.type === 'quote') {
          return (
            <blockquote key={i}>
              {b.lines.map((l, j) => (
                <F key={j}>
                  {j > 0 && <br />}
                  {inline(l)}
                </F>
              ))}
            </blockquote>
          )
        }
        if (b.type === 'list') {
          const List = b.ordered ? 'ol' : 'ul'
          return (
            <List key={i}>
              {b.items.map((it, j) => (
                <li key={j} style={it.depth ? { marginLeft: `${it.depth * 1.3}em` } : undefined} className={cn(it.checked !== null && 'list-none -ml-5')}>
                  {it.checked !== null && (
                    <input type="checkbox" checked={it.checked} readOnly className="mr-2 translate-y-[1px] accent-[var(--accent)]" aria-label={it.checked ? '한 일' : '할 일'} />
                  )}
                  {inline(it.text)}
                </li>
              ))}
            </List>
          )
        }
        return (
          <p key={i}>
            {b.lines.map((l, j) => (
              <F key={j}>
                {j > 0 && <br />}
                {inline(l)}
              </F>
            ))}
          </p>
        )
      })}
    </div>
  )
}
