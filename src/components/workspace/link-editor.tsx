'use client'

import { FilePlus2, FileText } from 'lucide-react'
import { useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Textarea } from '@/components/ui/input'
import { cleanKeyword, keywordId, keywordKey, matchesQuery } from '@/lib/keyword'
import { cn } from '@/lib/utils'
import { useWs } from './context'

/**
 * 본문 편집 상자. [[ 를 치면 노트 이름을 골라 넣을 수 있다 (옵시디언처럼).
 * ⌘S(Ctrl+S) 저장, Esc 그만두기
 */
export function LinkEditor({
  value,
  onChange,
  onSave,
  onCancel,
  placeholder,
  label,
  maxLength,
  compact = false,
  autoFocus = true,
}: {
  value: string
  onChange: (v: string) => void
  onSave: () => void
  onCancel: () => void
  placeholder: string
  label: string
  maxLength: number
  /** 입력 상자 안에서 쓰는 작은 크기 (피드백·카드) */
  compact?: boolean
  autoFocus?: boolean
}) {
  const ws = useWs()
  const ref = useRef<HTMLTextAreaElement>(null)
  const [caret, setCaret] = useState(0)
  const [index, setIndex] = useState(0)
  const [dismissedAt, setDismissedAt] = useState<number | null>(null)
  const [pos, setPos] = useState({ top: 0, left: 0, width: 300 })

  // 커서 위치와, 고르기 창을 띄울 자리([[ 가 있는 곳)를 기억한다
  const track = (el: HTMLTextAreaElement) => {
    const at = el.value.slice(0, el.selectionStart).lastIndexOf('[[')
    setCaret(el.selectionStart)
    if (at >= 0) setPos({ ...caretPoint(el, at), width: el.clientWidth })
  }

  // 커서 바로 앞이 [[… 이고 아직 ]]로 닫히지 않았으면 고르기 창을 연다
  const open = useMemo(() => {
    const before = value.slice(0, caret)
    const at = before.lastIndexOf('[[')
    if (at < 0 || at === dismissedAt) return null
    const query = before.slice(at + 2)
    if (query.includes(']]') || query.includes('\n') || query.length > 40) return null
    return { at, query }
  }, [value, caret, dismissedAt])

  const options = useMemo(() => {
    if (!open) return []
    const q = open.query.trim()
    const notes = ws.model.fragments
      .filter((f) => f.kind === 'keyword' && (!q || matchesQuery(f.text, q)))
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, 7)
      .map((f) => ({ title: f.text, isNew: false }))
    if (q && keywordKey(q) && !ws.model.byId.has(keywordId(q))) notes.push({ title: cleanKeyword(q), isNew: true })
    return notes
  }, [open, ws.model])

  const current = Math.min(index, Math.max(options.length - 1, 0))

  const insert = (title: string) => {
    if (!open) return
    const el = ref.current
    const after = value.slice(caret)
    // 이미 닫는 ]]가 바로 뒤에 있으면 다시 붙이지 않는다
    const closing = after.startsWith(']]') ? '' : ']]'
    const next = `${value.slice(0, open.at)}[[${title}${closing}${after}`
    const end = open.at + 2 + title.length + 2
    onChange(next)
    setIndex(0)
    requestAnimationFrame(() => {
      el?.focus()
      el?.setSelectionRange(end, end)
      setCaret(end)
    })
  }

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
      e.preventDefault()
      onSave()
      return
    }
    if (open && options.length > 0 && !e.nativeEvent.isComposing) {
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        setIndex((i) => Math.min(i + 1, options.length - 1))
        return
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault()
        setIndex((i) => Math.max(i - 1, 0))
        return
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault()
        insert(options[current].title)
        return
      }
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        setDismissedAt(open.at)
        return
      }
    }
    if (e.key === 'Escape') {
      e.stopPropagation()
      onCancel()
    }
  }

  return (
    <div className="relative">
      <Textarea
        ref={ref}
        value={value}
        onChange={(e) => {
          onChange(e.target.value)
          track(e.target)
          setDismissedAt(null)
        }}
        onSelect={(e) => track(e.currentTarget)}
        onKeyDown={onKeyDown}
        maxLength={maxLength}
        autoFocus={autoFocus}
        placeholder={placeholder}
        aria-label={label}
        className={
          compact
            ? 'min-h-32'
            : 'min-h-[50vh] border-transparent bg-transparent px-0 text-[15.5px] leading-[1.75] shadow-none focus-visible:border-transparent focus-visible:ring-0 md:text-[15.5px]'
        }
      />
      {open && options.length > 0 && (
        <ul
          role="listbox"
          aria-label="링크할 노트"
          style={{ top: pos.top + 28, left: Math.min(pos.left, Math.max(0, pos.width - 288)) }}
          className="absolute z-20 w-72 overflow-hidden rounded-lg border border-line bg-raised p-1 shadow-[0_12px_32px_rgb(40_30_20/0.16)]">
          {options.map((o, i) => (
            <li key={o.title + o.isNew} role="option" aria-selected={i === current}>
              <button
                type="button"
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => insert(o.title)}
                className={cn('flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-sm', i === current ? 'bg-accent-soft' : 'hover:bg-hover')}
              >
                {o.isNew ? <FilePlus2 className="size-4 text-ink-2" strokeWidth={1.75} /> : <FileText className="size-4 text-ink-2" strokeWidth={1.75} />}
                <span className="truncate text-ink">{o.isNew ? `‘${o.title}’ 새 노트로 링크` : o.title}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** 글 상자 안 한 글자의 위치 (같은 모양의 보이지 않는 칸에 글을 옮겨 재어 본다) */
function caretPoint(el: HTMLTextAreaElement, index: number): { top: number; left: number } {
  const style = window.getComputedStyle(el)
  const mirror = document.createElement('div')
  for (const prop of ['fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing', 'paddingTop', 'paddingLeft', 'paddingRight', 'borderTopWidth', 'borderLeftWidth', 'wordBreak', 'overflowWrap'] as const) {
    mirror.style[prop] = style[prop]
  }
  mirror.style.position = 'absolute'
  mirror.style.visibility = 'hidden'
  mirror.style.whiteSpace = 'pre-wrap'
  mirror.style.width = `${el.clientWidth}px`
  mirror.textContent = el.value.slice(0, index)
  const mark = document.createElement('span')
  mark.textContent = '\u200b'
  mirror.appendChild(mark)
  document.body.appendChild(mirror)
  const point = { top: mark.offsetTop - el.scrollTop, left: mark.offsetLeft }
  mirror.remove()
  return point
}
