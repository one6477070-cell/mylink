'use client'

import { FilePlus2, FileText, Hash, Slash } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Textarea } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { useWs } from './context'
import {
  findTrigger,
  noteOptions,
  placeText,
  slashOptions,
  tagOptions,
  toggleLinePrefix,
  type EditorApi,
} from './editor-commands'
import { EditorToolbar, useIsPhone } from './editor-toolbar'

export type EditorProps = {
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
  /** 열 때 커서를 글 끝에 (새 노트의 #태그 줄 다음) */
  startAtEnd?: boolean
}

type Option = { key: string; label: string; icon: 'note' | 'new' | 'tag' | 'slash'; hint?: string; apply: () => void }

/**
 * 마크다운 글자 그대로 고치는 상자.
 * [[ 노트 고르기, #태그 고르기, / 명령 메뉴. ⌘S 저장, Esc 그만두기, ⌘B 굵게, ⌘⇧H 형광펜
 */
export function SourceEditor({
  value,
  onChange,
  onSave,
  onCancel,
  placeholder,
  label,
  maxLength,
  compact = false,
  autoFocus = true,
  startAtEnd = false,
}: EditorProps) {
  const ws = useWs()
  const phone = useIsPhone()
  const ref = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    const el = ref.current
    if (startAtEnd && el) el.setSelectionRange(el.value.length, el.value.length)
    // 처음 열 때 한 번만
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const [caret, setCaret] = useState(0)
  const [focused, setFocused] = useState(false)
  const [index, setIndex] = useState(0)
  const [dismissedAt, setDismissedAt] = useState<number | null>(null)
  const [pos, setPos] = useState({ top: 0, left: 0, width: 300 })

  // 글을 바꾼 뒤 커서를 둘 자리. 화면에 글이 들어간 바로 다음(다음 글자를 치기 전)에 놓는다
  const pending = useRef<[number, number] | null>(null)
  useLayoutEffect(() => {
    const el = ref.current
    const sel = pending.current
    if (!el || !sel) return
    pending.current = null
    el.focus()
    el.setSelectionRange(sel[0], sel[1])
    track(el)
  })

  const commit = (next: string, nextCaret: number, selEnd = nextCaret) => {
    if (next.length > maxLength) return
    pending.current = [nextCaret, selEnd]
    onChange(next)
    setIndex(0)
  }

  const trigger = useMemo(() => {
    const t = findTrigger(value.slice(0, caret))
    return t && t.at !== dismissedAt ? t : null
  }, [value, caret, dismissedAt])

  // 커서 위치와, 고르기 창을 띄울 자리를 기억한다
  function track(el: HTMLTextAreaElement) {
    setCaret(el.selectionStart)
    const t = findTrigger(el.value.slice(0, el.selectionStart))
    if (t) setPos({ ...caretPoint(el, t.at), width: el.clientWidth })
  }

  const options: Option[] = useMemo(() => {
    if (!trigger) return []
    const after = value.slice(caret)
    if (trigger.type === 'note') {
      return noteOptions(ws.model, trigger.query).map((o) => ({
        key: `n:${o.title}:${o.isNew}`,
        label: o.isNew ? `‘${o.title}’ 새 노트로 링크` : o.title,
        icon: o.isNew ? 'new' : 'note',
        apply: () => {
          // 이미 닫는 ]]가 바로 뒤에 있으면 다시 붙이지 않는다
          const rest = after.startsWith(']]') ? after.slice(2) : after
          const ins = `[[${o.title}]]`
          commit(value.slice(0, trigger.at) + ins + rest, trigger.at + ins.length)
        },
      }))
    }
    if (trigger.type === 'tag') {
      return tagOptions(ws.model, trigger.query).map((o) => ({
        key: `t:${o.tag}`,
        label: o.isNew ? `#${o.tag} 새 태그` : `#${o.tag}`,
        hint: o.count ? String(o.count) : undefined,
        icon: 'tag',
        apply: () => {
          const ins = `#${o.tag} `
          const rest = after.startsWith(' ') ? after.slice(1) : after
          commit(value.slice(0, trigger.at) + ins + rest, trigger.at + ins.length)
        },
      }))
    }
    return slashOptions(trigger.query).map((it) => ({
      key: `s:${it.id}`,
      label: it.label,
      icon: 'slash',
      apply: () => {
        const placed = placeText(value, trigger.at, it)
        commit(value.slice(0, trigger.at) + placed.insert + after, placed.caret)
      },
    }))
    // commit는 매번 새로 만들어지지만 value·caret이 같으면 결과도 같다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trigger, ws.model, value, caret])

  const current = Math.min(index, Math.max(options.length - 1, 0))

  const api: EditorApi = {
    wrap: (before, after) => {
      const el = ref.current
      if (!el) return
      const s = el.selectionStart
      const e = el.selectionEnd
      const inner = value.slice(s, e)
      commit(value.slice(0, s) + before + inner + after + value.slice(e), s + before.length, s + before.length + inner.length)
    },
    linePrefix: (prefix) => {
      const el = ref.current
      if (!el) return
      const s = el.selectionStart
      const ls = value.lastIndexOf('\n', s - 1) + 1
      const le = value.indexOf('\n', s) < 0 ? value.length : value.indexOf('\n', s)
      const line = value.slice(ls, le)
      const p = typeof prefix === 'function' ? prefix(line) : prefix
      const r = toggleLinePrefix(line, p)
      commit(value.slice(0, ls) + r.line + value.slice(le), Math.max(ls, s + r.shift))
    },
    insert: (text) => {
      const el = ref.current
      if (!el) return
      const s = el.selectionStart
      const e = el.selectionEnd
      // 줄 맨 앞이거나 앞이 빈칸이면 앞 빈칸은 넣지 않는다
      const t = text.startsWith(' ') && (s === 0 || /\s/.test(value[s - 1])) ? text.slice(1) : text
      setDismissedAt(null)
      commit(value.slice(0, s) + t + value.slice(e), s + t.length)
    },
    focus: () => ref.current?.focus(),
    blur: () => ref.current?.blur(),
  }

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    const mod = e.metaKey || e.ctrlKey
    if (mod && e.key.toLowerCase() === 's') {
      e.preventDefault()
      onSave()
      return
    }
    if (mod && !e.shiftKey && e.key.toLowerCase() === 'b') {
      e.preventDefault()
      api.wrap('**', '**')
      return
    }
    if (mod && e.shiftKey && e.key.toLowerCase() === 'h') {
      e.preventDefault()
      api.wrap('==', '==')
      return
    }
    if (trigger && options.length > 0 && !e.nativeEvent.isComposing) {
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
        options[current].apply()
        return
      }
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        setDismissedAt(trigger.at)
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
          setIndex(0)
        }}
        onSelect={(e) => track(e.currentTarget)}
        onKeyDown={onKeyDown}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        maxLength={maxLength}
        autoFocus={autoFocus}
        placeholder={placeholder}
        aria-label={label}
        className={
          compact
            ? 'min-h-32'
            : 'note-editor min-h-[50vh] border-transparent bg-transparent px-0 leading-[1.75] shadow-none focus-visible:border-transparent focus-visible:ring-0'
        }
      />
      {focused && trigger && options.length > 0 && (
        <PickMenu
          label={trigger.type === 'note' ? '링크할 노트' : trigger.type === 'tag' ? '태그' : '넣을 것'}
          options={options}
          current={current}
          style={{ top: pos.top + 28, left: Math.min(pos.left, Math.max(0, pos.width - 288)) }}
        />
      )}
      <EditorToolbar api={api} visible={phone && focused && !compact} />
    </div>
  )
}

function PickMenu({ label, options, current, style }: { label: string; options: Option[]; current: number; style: React.CSSProperties }) {
  return (
    <ul
      role="listbox"
      aria-label={label}
      style={style}
      className="absolute z-20 max-h-72 w-72 overflow-y-auto rounded-lg border border-line bg-raised p-1 shadow-[0_12px_32px_rgb(var(--shadow)/0.16)]"
    >
      {options.map((o, i) => (
        <li key={o.key} role="option" aria-selected={i === current}>
          <button
            type="button"
            onPointerDown={(e) => e.preventDefault()}
            onClick={o.apply}
            className={cn('flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-sm', i === current ? 'bg-accent-soft' : 'hover:bg-hover')}
          >
            {o.icon === 'new' ? (
              <FilePlus2 className="size-4 shrink-0 text-ink-2" strokeWidth={1.75} />
            ) : o.icon === 'tag' ? (
              <Hash className="size-4 shrink-0 text-ink-2" strokeWidth={1.75} />
            ) : o.icon === 'slash' ? (
              <Slash className="size-4 shrink-0 text-ink-2" strokeWidth={1.75} />
            ) : (
              <FileText className="size-4 shrink-0 text-ink-2" strokeWidth={1.75} />
            )}
            <span className="truncate text-ink">{o.label}</span>
            {o.hint && <span className="ml-auto text-xs text-ink-3">{o.hint}</span>}
          </button>
        </li>
      ))}
    </ul>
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
  mark.textContent = '​'
  mirror.appendChild(mark)
  document.body.appendChild(mirror)
  const point = { top: mark.offsetTop - el.scrollTop, left: mark.offsetLeft }
  mirror.remove()
  return point
}
