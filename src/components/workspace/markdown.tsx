'use client'

import { ChevronRight } from 'lucide-react'
import { Fragment as F, useState, type ReactNode } from 'react'
import { displayThought, keywordKey } from '@/lib/keyword'
import { cn } from '@/lib/utils'
import { useWs } from './context'

/*
 * 노트 본문 읽기 모드: 옵시디언 마크다운을 노션처럼 읽기 좋게 그린다 (사용자 요청, 2026-12-13).
 * 블록: 제목(#, 접기), 목록·체크 목록(- 1. - [ ]), 인용(>), 구분선(---), 코드 블록(```), 표(| |)
 * 글자: **굵게**, *기울임*, ~~취소선~~, `코드`, ==형광펜==, [[링크]], [[노트#제목]], [[노트|별칭]], #태그, [글](주소), 주소, ![설명](주소)
 * 옵시디언 콜아웃(> [!메모])은 따로 꾸미지 않고 제목만 굵게 보이는 인용으로 둔다 (콜아웃은 나중에 고민하기로 함).
 * HTML은 그리지 않는다 (글자 그대로 보인다).
 */

type Props = {
  text: string
  exists: (id: string) => boolean
  onLink: (target: string, id: string) => void
  onTag?: (tag: string) => void
  /** 체크 목록을 눌렀을 때: 본문의 몇 번째 줄(0부터)인지와 바뀔 값. 없으면 눌러도 바뀌지 않는다 */
  onToggleTask?: (line: number, checked: boolean) => void
  /** 바뀐 줄(0부터): 그 줄이 든 블록을 옅게 칠한다 (매뉴얼 '바뀐 곳') */
  changed?: Set<number>
}

type Item = { depth: number; text: string; checked: boolean | null; line: number }

type Block = (
  | { type: 'h'; level: number; text: string }
  | { type: 'hr' }
  | { type: 'quote'; title: string | null; lines: string[] }
  | { type: 'list'; ordered: boolean; items: Item[] }
  | { type: 'code'; lang: string; text: string }
  | { type: 'table'; head: string[]; align: ('left' | 'center' | 'right' | null)[]; rows: string[][] }
  | { type: 'p'; lines: string[] }
) & { at?: number }

const LIST = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/
const FENCE = /^\s*(```|~~~)\s*([\w+-]*)\s*$/
const TABLE_SEP = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/

function cells(line: string): string[] {
  return line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim())
}

function parseBlocks(text: string): Block[] {
  const blocks: Block[] = []
  const lines = text.replace(/\r/g, '').split('\n')
  let i = 0
  // 블록마다 시작 줄을 적는다 (바뀐 줄로 가기·칠하기)
  let marked = 0
  let start = 0
  while (i < lines.length) {
    for (; marked < blocks.length; marked++) blocks[marked].at = start
    const line = lines[i]
    if (!line.trim()) {
      i++
      continue
    }
    start = i
    const fence = line.match(FENCE)
    if (fence) {
      const body: string[] = []
      i++
      while (i < lines.length && !lines[i].trim().startsWith(fence[1])) body.push(lines[i++])
      i++
      blocks.push({ type: 'code', lang: fence[2], text: body.join('\n') })
      continue
    }
    const h = line.match(/^(#{1,6})\s+(.*)$/)
    if (h) {
      blocks.push({ type: 'h', level: h[1].length, text: h[2] })
      i++
      continue
    }
    if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
      blocks.push({ type: 'hr' })
      i++
      continue
    }
    if (line.includes('|') && i + 1 < lines.length && TABLE_SEP.test(lines[i + 1]) && lines[i + 1].includes('-')) {
      const head = cells(line)
      const align = cells(lines[i + 1]).map((c) => (c.startsWith(':') && c.endsWith(':') ? 'center' : c.endsWith(':') ? 'right' : c.startsWith(':') ? 'left' : null))
      i += 2
      const rows: string[][] = []
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) rows.push(cells(lines[i++]))
      blocks.push({ type: 'table', head, align, rows })
      continue
    }
    if (/^\s*>/.test(line)) {
      const q: string[] = []
      while (i < lines.length && /^\s*>/.test(lines[i])) q.push(lines[i++].replace(/^\s*>\s?/, ''))
      // 옵시디언 콜아웃 표시([!종류]제목)는 걷어 내고 제목만 남긴다
      const callout = q[0]?.match(/^\[!([^\]]+)\][+-]?\s*(.*)$/)
      if (callout) q.shift()
      blocks.push({ type: 'quote', title: callout ? callout[2] || callout[1] : null, lines: q })
      continue
    }
    if (LIST.test(line)) {
      const ordered = /^\s*\d/.test(line)
      const items: Item[] = []
      while (i < lines.length && LIST.test(lines[i])) {
        const m = lines[i].match(LIST)!
        const task = m[3].match(/^\[( |x|X)\](?:\s+(.*))?$/)
        items.push({
          depth: Math.floor(m[1].replace(/\t/g, '    ').length / 2),
          text: task ? (task[2] ?? '') : m[3],
          checked: task ? task[1] !== ' ' : null,
          line: i,
        })
        i++
      }
      blocks.push({ type: 'list', ordered, items })
      continue
    }
    const p: string[] = []
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^(#{1,6}\s|\s*>)/.test(lines[i]) &&
      !LIST.test(lines[i]) &&
      !FENCE.test(lines[i]) &&
      !/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(lines[i]) &&
      // 표는 글 바로 아래에서도 시작한다 (GFM·바로 보기 편집기와 같게)
      !(p.length > 0 && lines[i].includes('|') && i + 1 < lines.length && TABLE_SEP.test(lines[i + 1]) && lines[i + 1].includes('-'))
    )
      p.push(lines[i++])
    if (p.length === 0) {
      // 위 조건에 걸리지만 블록이 되지 못한 줄(예: 빈 '>')은 글자로 둔다
      blocks.push({ type: 'p', lines: [lines[i++]] })
      continue
    }
    blocks.push({ type: 'p', lines: p })
  }
  for (; marked < blocks.length; marked++) blocks[marked].at = start
  return blocks
}

const URL_CHARS = String.raw`https?:\/\/[^\s<>()\]]+[^\s<>()\].,!?;:'"]`
const INLINE = new RegExp(
  [
    String.raw`\[\[(?<wiki>[^[\]\n]+)\]\]`,
    String.raw`!\[(?<imgAlt>[^\]\n]*)\]\((?<img>${URL_CHARS})\)`,
    String.raw`\[(?<linkText>[^[\]\n]+)\]\((?<link>${URL_CHARS})\)`,
    String.raw`\*\*(?<bold>[^*\n]+)\*\*`,
    String.raw`~~(?<strike>[^~\n]+)~~`,
    String.raw`\x60(?<code>[^\x60\n]+)\x60`,
    String.raw`\*(?<em>[^*\n]+)\*`,
    String.raw`==(?<mark>[^=\n]+)==`,
    String.raw`(?<lead>^|[\s(])#(?<tag>[\p{L}\p{N}_/-]*[\p{L}_][\p{L}\p{N}_/-]*)`,
    String.raw`(?<url>${URL_CHARS})`,
  ].join('|'),
  'gu',
)

/** [[노트#제목]]을 눌렀을 때 그 노트의 제목으로 내려간다 (노트가 열린 뒤) */
function scrollToHeading(heading: string) {
  const want = heading.trim().toLowerCase()
  let tries = 0
  const find = () => {
    const hs = document.querySelectorAll<HTMLElement>('[data-note-body] [data-h]')
    const hit = [...hs].find((h) => (h.textContent ?? '').trim().toLowerCase() === want)
    if (hit) hit.scrollIntoView({ behavior: 'smooth', block: 'start' })
    else if (tries++ < 10) window.setTimeout(find, 80)
  }
  window.setTimeout(find, 60)
}

function Inline({ text, exists, onLink, onTag, idOf }: Props & { idOf: (t: string) => string }): ReactNode {
  const out: ReactNode[] = []
  let last = 0
  let k = 0
  for (const m of text.matchAll(INLINE)) {
    const g = m.groups ?? {}
    const at = m.index ?? 0
    // 태그 앞의 띄어쓰기는 글자로 남긴다
    const lead = g.lead ?? ''
    if (at + lead.length > last) out.push(text.slice(last, at + lead.length))
    if (g.wiki !== undefined) {
      const [left, alias] = g.wiki.split('|')
      const [rawTarget, heading] = left.split('#')
      const target = rawTarget.trim()
      const label = alias?.trim() || (heading && target ? `${target} › ${heading.trim()}` : left.trim())
      if (!keywordKey(target)) out.push(m[0])
      else {
        const id = idOf(target)
        const ok = exists(id)
        out.push(
          <button
            key={k++}
            type="button"
            onClick={() => {
              onLink(target, id)
              if (heading && ok) scrollToHeading(heading)
            }}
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
    } else if (g.img !== undefined) {
      // eslint-disable-next-line @next/next/no-img-element
      out.push(<img key={k++} src={g.img} alt={g.imgAlt || ''} loading="lazy" referrerPolicy="no-referrer" className="my-2 max-h-[480px] max-w-full rounded-md" />)
    } else if (g.link !== undefined) {
      out.push(
        <a key={k++} href={g.link} target="_blank" rel="noopener noreferrer nofollow" className="text-accent underline decoration-accent/40 underline-offset-[3px] hover:decoration-accent">
          {g.linkText}
        </a>,
      )
    } else if (g.bold !== undefined) out.push(<strong key={k++}>{g.bold}</strong>)
    else if (g.strike !== undefined) out.push(<s key={k++}>{g.strike}</s>)
    else if (g.code !== undefined) out.push(<code key={k++}>{g.code}</code>)
    else if (g.em !== undefined) out.push(<em key={k++}>{g.em}</em>)
    else if (g.mark !== undefined) {
      // 옵시디언의 ==형광펜==
      out.push(
        <mark key={k++}>
          <Inline text={g.mark} exists={exists} onLink={onLink} onTag={onTag} idOf={idOf} />
        </mark>,
      )
    } else if (g.tag !== undefined) {
      const tag = g.tag
      out.push(
        <button
          key={k++}
          type="button"
          onClick={() => onTag?.(tag)}
          title={`#${tag} 모아 보기`}
          className="rounded-full bg-accent-soft px-1.5 py-px text-[0.85em] font-medium text-accent hover:brightness-95"
        >
          #{tag}
        </button>,
      )
    } else if (g.url !== undefined) {
      out.push(
        <a key={k++} href={g.url} target="_blank" rel="noopener noreferrer nofollow" className="break-all text-accent underline decoration-accent/40 underline-offset-[3px] hover:decoration-accent">
          {g.url}
        </a>,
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
      text: displayThought(b.text).replace(/\*\*|==|`|~~/g, '').replace(/(^|\s)#(?=\S)/g, '$1').trim(),
    }))
}

/** 체크 목록 한 줄을 바꾼 본문 (읽기 화면에서 체크를 눌렀을 때) */
export function toggleTaskLine(text: string, line: number, checked: boolean): string {
  const lines = text.split('\n')
  if (line < 0 || line >= lines.length) return text
  lines[line] = lines[line].replace(/^(\s*(?:[-*+]|\d+[.)])\s+)\[( |x|X)\]/, `$1[${checked ? 'x' : ' '}]`)
  return lines.join('\n')
}

export function Markdown(props: Props) {
  const ws = useWs()
  const all: Props = { ...props, onTag: props.onTag ?? ((tag) => ws.open({ kind: 'tag', tag })) }
  const blocks = parseBlocks(props.text)
  // 접은 제목 (블록 번호). 보는 사람의 화면이라 저장하지 않는다
  const [folded, setFolded] = useState<Set<number>>(() => new Set())
  const inline = (t: string) => <Inline {...all} idOf={ws.model.idOf} text={t} />
  // 블록마다: 제목 번호(목차와 같은 data-h), 접힌 제목 아래라서 숨길지
  const meta: { h: number; hidden: boolean }[] = []
  {
    let h = 0
    let hideBelow: number | null = null
    for (let i = 0; i < blocks.length; i++) {
      const b = blocks[i]
      if (b.type === 'h') {
        const hidden = hideBelow !== null && b.level > hideBelow
        meta.push({ h: h++, hidden })
        if (!hidden) hideBelow = folded.has(i) ? b.level : null
      } else meta.push({ h: -1, hidden: hideBelow !== null })
    }
  }
  // 블록이 덮는 줄: 시작 줄부터 다음 블록 앞까지
  const ch = props.changed
  const touched = (i: number) => {
    if (!ch || ch.size === 0) return false
    const from = blocks[i].at ?? 0
    const to = (blocks[i + 1]?.at ?? Number.MAX_SAFE_INTEGER) - 1
    for (const n of ch) if (n >= from && n <= to) return true
    return false
  }
  const mark = (i: number) => ({ 'data-line': blocks[i].at, className: touched(i) ? 'md-changed' : undefined })
  return (
    <div className="prose-note">
      {blocks.map((b, i) => {
        if (meta[i].hidden) return null
        if (b.type === 'h') {
          const Tag = `h${Math.min(b.level, 4)}` as 'h1' | 'h2' | 'h3' | 'h4'
          const isFolded = folded.has(i)
          return (
            <Tag key={i} data-h={meta[i].h} data-line={b.at} className={cn('group/h relative scroll-mt-4', touched(i) && 'md-changed')}>
              <button
                type="button"
                aria-label={isFolded ? '펼치기' : '접기'}
                aria-expanded={!isFolded}
                onClick={() =>
                  setFolded((s) => {
                    const n = new Set(s)
                    if (n.has(i)) n.delete(i)
                    else n.add(i)
                    return n
                  })
                }
                className={cn(
                  'absolute -left-6 top-1/2 grid size-5 -translate-y-1/2 place-items-center rounded text-ink-3 hover:bg-hover hover:text-ink',
                  isFolded ? 'opacity-100' : 'opacity-0 focus-visible:opacity-100 group-hover/h:opacity-100 max-md:opacity-60',
                )}
              >
                <ChevronRight className={cn('size-4 transition-transform', !isFolded && 'rotate-90')} strokeWidth={1.75} />
              </button>
              {inline(b.text)}
              {isFolded && <span className="ml-2 align-middle text-[0.6em] font-normal text-ink-3">접힘</span>}
            </Tag>
          )
        }
        if (b.type === 'hr') return <hr key={i} {...mark(i)} />
        if (b.type === 'code') {
          return (
            <pre key={i} data-line={b.at} className={cn('code-block', touched(i) && 'md-changed')}>
              <code>{b.text}</code>
            </pre>
          )
        }
        if (b.type === 'table') {
          return (
            <div key={i} data-line={b.at} className={cn('table-wrap thin-scroll', touched(i) && 'md-changed')}>
              <table>
                <thead>
                  <tr>
                    {b.head.map((c, j) => (
                      <th key={j} style={b.align[j] ? { textAlign: b.align[j]! } : undefined}>
                        {inline(c)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {b.rows.map((r, ri) => (
                    <tr key={ri}>
                      {b.head.map((_, j) => (
                        <td key={j} style={b.align[j] ? { textAlign: b.align[j]! } : undefined}>
                          {inline(r[j] ?? '')}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        }
        if (b.type === 'quote') {
          return (
            <blockquote key={i} {...mark(i)}>
              {b.title && <p className="font-semibold text-ink">{inline(b.title)}</p>}
              {b.lines.map((l, j) => (
                <F key={j}>
                  {(j > 0 || b.title) && <br />}
                  {inline(l)}
                </F>
              ))}
            </blockquote>
          )
        }
        if (b.type === 'list') {
          const List = b.ordered ? 'ol' : 'ul'
          return (
            <List key={i} data-line={b.at}>
              {b.items.map((it, j) => (
                <li
                  key={j}
                  data-line={it.line}
                  style={it.depth ? { marginLeft: `${it.depth * 1.3}em` } : undefined}
                  className={cn(it.checked !== null && 'task list-none -ml-5', it.checked && 'task-done', ch?.has(it.line) && 'md-changed')}
                >
                  {it.checked !== null && (
                    <input
                      type="checkbox"
                      checked={it.checked}
                      readOnly={!props.onToggleTask}
                      onChange={(e) => props.onToggleTask?.(it.line, e.target.checked)}
                      className={cn('mr-2 size-[1.05em] translate-y-[2px] accent-[var(--accent)]', props.onToggleTask && 'cursor-pointer')}
                      aria-label={it.checked ? '한 일' : '할 일'}
                    />
                  )}
                  <span>{inline(it.text)}</span>
                </li>
              ))}
            </List>
          )
        }
        return (
          <p key={i} {...mark(i)}>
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
