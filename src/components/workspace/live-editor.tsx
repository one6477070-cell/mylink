'use client'

import {
  autocompletion,
  startCompletion,
  type Completion,
  type CompletionContext,
  type CompletionResult,
} from '@codemirror/autocomplete'
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands'
import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { ensureSyntaxTree, HighlightStyle, syntaxHighlighting, syntaxTree } from '@codemirror/language'
import {
  Annotation,
  EditorSelection,
  EditorState,
  Prec,
  StateEffect,
  StateField,
  type Range,
} from '@codemirror/state'
import { Decoration, EditorView, keymap, placeholder as cmPlaceholder, WidgetType, type DecorationSet } from '@codemirror/view'
import { tags as t } from '@lezer/highlight'
import { useEffect, useRef, useState } from 'react'
import type { MapModel } from '@/lib/graph'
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
import type { EditorProps } from './source-editor'

/*
 * 바로 보기(라이브 프리뷰) 편집기. 옵시디언처럼 커서가 있는 줄만 마크다운 글자(#, **, [[ ]])가 보이고
 * 나머지 줄은 읽는 모양 그대로 보인다. 저장되는 글은 마크다운 그대로다.
 * 표·코드 블록은 커서가 밖에 있으면 그림으로, 누르면 글자로 바뀐다.
 * 설정에서 끄면 마크다운 글자 그대로 고치는 상자(source-editor.tsx)를 쓴다.
 */

/** 바깥(React)에서 바꾼 글: onChange를 다시 부르지 않는다 */
const External = Annotation.define<boolean>()
const setFocus = StateEffect.define<boolean>()

const focusField = StateField.define<boolean>({
  create: () => false,
  update(v, tr) {
    for (const e of tr.effects) if (e.is(setFocus)) return e.value
    return v
  },
})

class BulletWidget extends WidgetType {
  eq() {
    return true
  }
  toDOM() {
    const s = document.createElement('span')
    s.className = 'cm-bullet'
    s.textContent = '•'
    return s
  }
}

class CheckWidget extends WidgetType {
  constructor(readonly checked: boolean) {
    super()
  }
  eq(o: CheckWidget) {
    return o.checked === this.checked
  }
  toDOM() {
    const box = document.createElement('input')
    box.type = 'checkbox'
    box.className = 'cm-task-check'
    box.checked = this.checked
    box.setAttribute('aria-label', this.checked ? '한 일' : '할 일')
    return box
  }
  ignoreEvent() {
    return false
  }
}

class RuleWidget extends WidgetType {
  eq() {
    return true
  }
  toDOM() {
    const s = document.createElement('span')
    s.className = 'cm-hr'
    return s
  }
}

/** 표·코드 블록을 읽는 모양으로 (누르면 그 자리로 커서가 들어간다) */
class BlockWidget extends WidgetType {
  constructor(
    readonly kind: 'table' | 'code',
    readonly src: string,
  ) {
    super()
  }
  eq(o: BlockWidget) {
    return o.kind === this.kind && o.src === this.src
  }
  toDOM() {
    const wrap = document.createElement('div')
    wrap.className = 'cm-block-preview'
    if (this.kind === 'code') {
      const lines = this.src.split('\n')
      const pre = document.createElement('pre')
      pre.className = 'code-block'
      const code = document.createElement('code')
      code.textContent = lines.slice(1, lines[lines.length - 1].trim().startsWith('```') ? -1 : undefined).join('\n')
      pre.appendChild(code)
      wrap.appendChild(pre)
      return wrap
    }
    const rows = this.src
      .split('\n')
      .filter((l) => l.trim())
      .map((l) =>
        l
          .trim()
          .replace(/^\||\|$/g, '')
          .split('|')
          .map((c) => c.trim()),
      )
    const box = document.createElement('div')
    box.className = 'table-wrap'
    const table = document.createElement('table')
    rows.forEach((cells, i) => {
      if (i === 1 && cells.every((c) => /^:?-{1,}:?$/.test(c))) return
      const tr = document.createElement('tr')
      for (const c of cells) {
        const cell = document.createElement(i === 0 ? 'th' : 'td')
        cell.textContent = c.replace(/\*\*|==|\[\[|\]\]/g, '')
        tr.appendChild(cell)
      }
      table.appendChild(tr)
    })
    box.appendChild(table)
    wrap.appendChild(box)
    return wrap
  }
  ignoreEvent() {
    return false
  }
}

const hide = Decoration.replace({})
const WIKI = /\[\[([^\]|\n]+)(?:\|([^\]\n]+))?\]\]/g
const MARK = /==([^=\n]+)==/g
const TAG = /(^|[\s(])#([^\s#[\](){}'",.!?]+)/g

function buildDecorations(state: EditorState): DecorationSet {
  const doc = state.doc
  const focused = state.field(focusField)
  const active = new Set<number>()
  if (focused) {
    for (const r of state.selection.ranges) {
      for (let n = doc.lineAt(r.from).number; n <= doc.lineAt(r.to).number; n++) active.add(n)
    }
  }
  const nearRange = (from: number, to: number) => focused && state.selection.ranges.some((r) => r.to >= from && r.from <= to)
  const lineActive = (pos: number) => active.has(doc.lineAt(pos).number)
  const rangeActive = (from: number, to: number) => {
    for (let n = doc.lineAt(from).number; n <= doc.lineAt(to).number; n++) if (active.has(n)) return true
    return false
  }
  const out: Range<Decoration>[] = []
  const lineClass = (from: number, to: number, cls: string) => {
    for (let n = doc.lineAt(from).number; n <= doc.lineAt(to).number; n++) out.push(Decoration.line({ class: cls }).range(doc.line(n).from))
  }
  /** 글자 뒤 빈칸 하나까지 */
  const withSpace = (to: number) => (doc.sliceString(to, to + 1) === ' ' ? to + 1 : to)
  const skip: [number, number][] = []

  const tree = ensureSyntaxTree(state, doc.length, 200) ?? syntaxTree(state)
  tree.iterate({
    enter(node) {
      const name = node.name
      const h = /^ATXHeading(\d)$/.exec(name)
      if (h) {
        lineClass(node.from, node.from, `cm-h cm-h${h[1]}`)
        return
      }
      switch (name) {
        case 'HeaderMark':
          if (node.node.parent?.name.startsWith('ATXHeading') && !lineActive(node.from)) out.push(hide.range(node.from, withSpace(node.to)))
          return
        case 'EmphasisMark':
        case 'StrikethroughMark':
          if (!lineActive(node.from)) out.push(hide.range(node.from, node.to))
          return
        case 'CodeMark':
          if (node.node.parent?.name === 'InlineCode' && !lineActive(node.from)) out.push(hide.range(node.from, node.to))
          return
        case 'FencedCode':
        case 'Table': {
          skip.push([node.from, node.to])
          if (!rangeActive(node.from, node.to)) {
            const from = doc.lineAt(node.from).from
            const to = doc.lineAt(node.to).to
            out.push(Decoration.replace({ widget: new BlockWidget(name === 'Table' ? 'table' : 'code', doc.sliceString(from, to)), block: true }).range(from, to))
            return false
          }
          lineClass(node.from, node.to, name === 'Table' ? 'cm-table-src' : 'cm-codeblock')
          return name === 'Table' ? undefined : false
        }
        case 'Blockquote':
          lineClass(node.from, node.to, 'cm-quote')
          return
        case 'QuoteMark':
          if (!lineActive(node.from)) out.push(hide.range(node.from, withSpace(node.to)))
          return
        case 'ListMark': {
          const item = node.node.parent
          if (!item || item.parent?.name !== 'BulletList') return
          const task = node.node.nextSibling?.name === 'Task' ? node.node.nextSibling.firstChild : null
          // 체크 목록: 커서가 '- [ ]' 위에 있을 때만 글자로, 아니면 네모 칸 하나로
          if (task?.name === 'TaskMarker') {
            if (!nearRange(node.from, task.to)) out.push(hide.range(node.from, withSpace(node.to)))
            return
          }
          if (!lineActive(node.from)) out.push(Decoration.replace({ widget: new BulletWidget() }).range(node.from, node.to))
          return
        }
        case 'TaskMarker': {
          const checked = /x/i.test(doc.sliceString(node.from, node.to))
          const mark = node.node.parent?.prevSibling
          if (!nearRange(mark?.name === 'ListMark' ? mark.from : node.from, node.to)) out.push(Decoration.replace({ widget: new CheckWidget(checked) }).range(node.from, node.to))
          const end = doc.lineAt(node.from).to
          if (checked && end > node.to) out.push(Decoration.mark({ class: 'cm-task-done' }).range(node.to, end))
          return
        }
        case 'HorizontalRule':
          if (!lineActive(node.from)) out.push(Decoration.replace({ widget: new RuleWidget() }).range(node.from, node.to))
          return
        case 'Link': {
          if (lineActive(node.from)) return
          const marks: { from: number; to: number }[] = []
          let url = ''
          for (let c = node.node.firstChild; c; c = c.nextSibling) {
            if (c.name === 'LinkMark') marks.push({ from: c.from, to: c.to })
            if (c.name === 'URL') url = doc.sliceString(c.from, c.to)
          }
          if (marks.length < 3 || !url) return
          out.push(hide.range(node.from, marks[0].to))
          if (marks[1].from > marks[0].to)
            out.push(Decoration.mark({ class: 'cm-ext-link', attributes: { 'data-href': url } }).range(marks[0].to, marks[1].from))
          out.push(hide.range(marks[1].from, node.to))
          return false
        }
      }
    },
  })

  // [[링크]]·==형광펜==·#태그 (마크다운 문법 나무에 없는 옵시디언 문법). 커서가 있는 줄은 글자 그대로 둔다
  for (let n = 1; n <= doc.lines; n++) {
    if (active.has(n)) continue
    const line = doc.line(n)
    if (skip.some(([a, b]) => line.from >= a && line.to <= b)) continue
    // `코드` 안은 건너뛴다
    const text = line.text.replace(/`[^`\n]*`/g, (s) => ' '.repeat(s.length))
    for (const m of text.matchAll(WIKI)) {
      const from = line.from + m.index
      const to = from + m[0].length
      const target = m[1].trim()
      const shownFrom = m[2] ? from + 2 + m[1].length + 1 : from + 2
      out.push(hide.range(from, shownFrom))
      out.push(Decoration.mark({ class: 'cm-wikilink', attributes: { 'data-wiki': target } }).range(shownFrom, to - 2))
      out.push(hide.range(to - 2, to))
    }
    for (const m of text.matchAll(MARK)) {
      const from = line.from + m.index
      const to = from + m[0].length
      out.push(hide.range(from, from + 2))
      out.push(Decoration.mark({ class: 'cm-mark' }).range(from + 2, to - 2))
      out.push(hide.range(to - 2, to))
    }
    for (const m of text.matchAll(TAG)) {
      const from = line.from + m.index + m[1].length
      out.push(Decoration.mark({ class: 'cm-tag', attributes: { 'data-tag': m[2] } }).range(from, from + 1 + m[2].length))
    }
  }
  return Decoration.set(out, true)
}

const livePreview = StateField.define<DecorationSet>({
  create: (state) => buildDecorations(state),
  update(deco, tr) {
    if (tr.docChanged || tr.selection || tr.effects.some((e) => e.is(setFocus)) || syntaxTree(tr.state) !== syntaxTree(tr.startState))
      return buildDecorations(tr.state)
    return deco
  },
  provide: (f) => EditorView.decorations.from(f),
})

const highlight = HighlightStyle.define([
  { tag: t.strong, fontWeight: '700' },
  { tag: t.emphasis, fontStyle: 'italic' },
  { tag: t.strikethrough, textDecoration: 'line-through' },
  { tag: t.monospace, class: 'cm-inline-code' },
  { tag: t.heading, fontWeight: '700' },
  { tag: t.link, color: 'var(--accent)' },
  { tag: t.url, color: 'var(--text-3)' },
  { tag: [t.processingInstruction, t.contentSeparator], color: 'var(--text-3)' },
  { tag: t.quote, color: 'var(--text-2)' },
])

type Handlers = {
  model: MapModel
  onChange: (v: string) => void
  onSave: () => void
  onCancel: () => void
  onLink: (title: string) => void
  onTag: (tag: string) => void
}

/** 글을 감싸기 (⌘B 굵게, ⌘⇧H 형광펜) */
function wrapWith(view: EditorView, before: string, after: string) {
  view.dispatch(
    view.state.changeByRange((r) => ({
      changes: [
        { from: r.from, insert: before },
        { from: r.to, insert: after },
      ],
      range: EditorSelection.range(r.from + before.length, r.to + before.length),
    })),
  )
  view.focus()
  return true
}

function completions(h: { current: Handlers }) {
  return (ctx: CompletionContext): CompletionResult | null => {
    const line = ctx.state.doc.lineAt(ctx.pos)
    const trig = findTrigger(ctx.state.sliceDoc(line.from, ctx.pos))
    if (!trig) return null
    const from = line.from + trig.at
    const model = h.current.model
    let options: Completion[]
    if (trig.type === 'note') {
      options = noteOptions(model, trig.query, 12).map((o) => ({
        label: o.isNew ? `‘${o.title}’ 새 노트로 링크` : o.title,
        type: o.isNew ? 'new' : 'note',
        apply: (view, _c, _f, to) => {
          const close = view.state.sliceDoc(to, to + 2) === ']]' ? to + 2 : to
          const ins = `[[${o.title}]]`
          view.dispatch({ changes: { from, to: close, insert: ins }, selection: { anchor: from + ins.length } })
        },
      }))
    } else if (trig.type === 'tag') {
      options = tagOptions(model, trig.query, 12).map((o) => ({
        label: o.isNew ? `#${o.tag} 새 태그` : `#${o.tag}`,
        detail: o.count ? String(o.count) : undefined,
        type: 'tag',
        apply: (view, _c, _f, to) => {
          const ins = `#${o.tag} `
          const end = view.state.sliceDoc(to, to + 1) === ' ' ? to + 1 : to
          view.dispatch({ changes: { from, to: end, insert: ins }, selection: { anchor: from + ins.length } })
        },
      }))
    } else {
      options = slashOptions(trig.query).map((it) => ({
        label: it.label,
        type: 'slash',
        apply: (view, _c, _f, to) => {
          const placed = placeText(view.state.doc.toString(), from, it)
          view.dispatch({ changes: { from, to, insert: placed.insert }, selection: { anchor: placed.caret } })
          if (it.id === 'link' || it.id === 'tag') setTimeout(() => startCompletion(view), 0)
        },
      }))
    }
    if (options.length === 0) return null
    return { from, options, filter: false }
  }
}

export default function LiveEditor({
  value,
  onChange,
  onSave,
  onCancel,
  placeholder,
  label,
  maxLength,
  autoFocus = true,
  startAtEnd = false,
}: EditorProps) {
  const ws = useWs()
  const phone = useIsPhone()
  const host = useRef<HTMLDivElement>(null)
  const viewRef = useRef<EditorView | null>(null)
  const [focused, setFocused] = useState(false)
  const handlers = useRef<Handlers>({
    model: ws.model,
    onChange,
    onSave,
    onCancel,
    onLink: ws.openTitle,
    onTag: (tag) => ws.open({ kind: 'tag', tag }),
  })
  useEffect(() => {
    handlers.current = {
      model: ws.model,
      onChange,
      onSave,
      onCancel,
      onLink: ws.openTitle,
      onTag: (tag) => ws.open({ kind: 'tag', tag }),
    }
  })

  // 편집기는 처음 한 번만 만든다. 글자 수 한도·안내 글이 바뀌는 일은 없다
  useEffect(() => {
    if (!host.current) return
    const h = handlers
    const view = new EditorView({
      parent: host.current,
      state: EditorState.create({
        doc: value,
        selection: { anchor: value.length },
        extensions: [
          focusField,
          livePreview,
          history(),
          markdown({ base: markdownLanguage }),
          syntaxHighlighting(highlight),
          EditorView.lineWrapping,
          cmPlaceholder(placeholder),
          EditorView.contentAttributes.of({ 'aria-label': label, spellcheck: 'false', autocapitalize: 'off' }),
          EditorView.focusChangeEffect.of((_s, focusing) => setFocus.of(focusing)),
          autocompletion({ override: [completions(h)], icons: false, closeOnBlur: true, maxRenderedOptions: 20 }),
          EditorState.transactionFilter.of((tr) => (tr.docChanged && tr.newDoc.length > maxLength && tr.newDoc.length > tr.startState.doc.length ? [] : tr)),
          Prec.high(
            keymap.of([
              { key: 'Mod-s', run: () => (h.current.onSave(), true), preventDefault: true },
              { key: 'Escape', run: () => (h.current.onCancel(), true) },
              { key: 'Mod-b', run: (v) => wrapWith(v, '**', '**') },
              { key: 'Mod-i', run: (v) => wrapWith(v, '*', '*') },
              { key: 'Mod-Shift-h', run: (v) => wrapWith(v, '==', '==') },
            ]),
          ),
          keymap.of([...defaultKeymap, ...historyKeymap]),
          EditorView.domEventHandlers({
            keydown(e) {
              // 지도 전체의 Esc(창 닫기 등)로 번지지 않게
              if (e.key === 'Escape') e.stopPropagation()
              return false
            },
            mousedown(e, v) {
              const el = e.target as HTMLElement
              const check = el.closest('.cm-task-check')
              if (check) {
                e.preventDefault()
                const pos = v.posAtDOM(check)
                const mark = v.state.sliceDoc(pos, pos + 3)
                if (/^\[[ xX]\]$/.test(mark)) v.dispatch({ changes: { from: pos + 1, to: pos + 2, insert: mark[1] === ' ' ? 'x' : ' ' } })
                return true
              }
              const wiki = el.closest<HTMLElement>('.cm-wikilink')
              if (wiki?.dataset.wiki) {
                e.preventDefault()
                h.current.onLink(wiki.dataset.wiki.split('#')[0].trim())
                return true
              }
              const tag = el.closest<HTMLElement>('.cm-tag')
              if (tag?.dataset.tag) {
                e.preventDefault()
                h.current.onTag(tag.dataset.tag)
                return true
              }
              const ext = el.closest<HTMLElement>('.cm-ext-link')
              if (ext?.dataset.href && /^https?:\/\//.test(ext.dataset.href)) {
                e.preventDefault()
                window.open(ext.dataset.href, '_blank', 'noopener')
                return true
              }
              const block = el.closest('.cm-block-preview')
              if (block) {
                e.preventDefault()
                const pos = v.posAtDOM(block)
                const line = v.state.doc.lineAt(pos)
                // 첫 줄(```·표 머리) 다음 줄 끝으로
                const target = line.number < v.state.doc.lines ? v.state.doc.line(line.number + 1).to : line.to
                v.dispatch({ selection: { anchor: target } })
                v.focus()
                return true
              }
              return false
            },
          }),
          EditorView.updateListener.of((u) => {
            if (u.focusChanged) setFocused(u.view.hasFocus)
            if (u.docChanged && !u.transactions.some((tr) => tr.annotation(External))) h.current.onChange(u.state.doc.toString())
          }),
        ],
      }),
    })
    viewRef.current = view
    if (startAtEnd) view.dispatch({ selection: { anchor: view.state.doc.length } })
    if (autoFocus) view.focus()
    return () => {
      view.destroy()
      viewRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // 바깥에서 글이 바뀌면(다른 사람이 고침·되돌리기) 편집기에도 넣는다
  useEffect(() => {
    const view = viewRef.current
    if (!view) return
    const now = view.state.doc.toString()
    if (now === value) return
    const head = Math.min(view.state.selection.main.head, value.length)
    view.dispatch({ changes: { from: 0, to: now.length, insert: value }, selection: { anchor: head }, annotations: External.of(true) })
  }, [value])

  const api: EditorApi = {
    wrap: (before, after) => {
      if (viewRef.current) wrapWith(viewRef.current, before, after)
    },
    linePrefix: (prefix) => {
      const v = viewRef.current
      if (!v) return
      const head = v.state.selection.main.head
      const line = v.state.doc.lineAt(head)
      const p = typeof prefix === 'function' ? prefix(line.text) : prefix
      const r = toggleLinePrefix(line.text, p)
      v.dispatch({ changes: { from: line.from, to: line.to, insert: r.line }, selection: { anchor: Math.max(line.from, head + r.shift) } })
      v.focus()
    },
    insert: (text) => {
      const v = viewRef.current
      if (!v) return
      const r = v.state.selection.main
      const prev = r.from > 0 ? v.state.sliceDoc(r.from - 1, r.from) : '\n'
      const ins = text.startsWith(' ') && /\s/.test(prev) ? text.slice(1) : text
      v.dispatch({ changes: { from: r.from, to: r.to, insert: ins }, selection: { anchor: r.from + ins.length } })
      v.focus()
      startCompletion(v)
    },
    focus: () => viewRef.current?.focus(),
    blur: () => viewRef.current?.contentDOM.blur(),
  }

  return (
    <div className="relative">
      <div ref={host} className="live-editor prose-note" />
      <EditorToolbar api={api} visible={phone && focused} />
    </div>
  )
}
