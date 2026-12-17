'use client'

import { ChevronDown, ChevronRight, FileText, Hash, PinOff, Search, StickyNote, X } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { fragmentLabel } from '@/lib/graph'
import { buildGraph, neighborhood } from '@/lib/graph-data'
import { matchesQuery } from '@/lib/keyword'
import { allTags, tagTree, type TagNode } from '@/lib/tags'
import { buildStructure, type TreeNode } from '@/lib/structure'
import { cn } from '@/lib/utils'
import { useWs } from './context'
import GraphCanvas from './graph-canvas'

/**
 * 왼쪽 사이드바: 위는 노트 목록('포함' 위계 나무, 분류 안 된 노트, 메모, 태그),
 * 아래는 지금 노트의 가까운 연결(로컬 그래프)
 */
export function LeftSidebar({
  currentId,
  localOpen,
  localDepth,
  onLocalOpen,
  onLocalDepth,
}: {
  currentId: string | null
  localOpen: boolean
  localDepth: 1 | 2
  onLocalOpen: (v: boolean) => void
  onLocalDepth: (v: 1 | 2) => void
}) {
  const [query, setQuery] = useState('')
  const q = query.trim()

  return (
    <div className="flex h-full min-h-0 flex-col bg-surface">
      <div className="px-2.5 pb-2 pt-2.5">
        <label className="flex h-8 items-center gap-2 rounded-md border border-line bg-raised px-2 text-sm focus-within:border-accent">
          <Search className="size-3.5 shrink-0 text-ink-3" strokeWidth={1.75} aria-hidden />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="노트 찾기"
            aria-label="노트 찾기"
            className="min-w-0 flex-1 bg-transparent text-ink outline-none placeholder:text-ink-3"
          />
          {query && (
            <button type="button" aria-label="찾기 지우기" onClick={() => setQuery('')} className="text-ink-3 hover:text-ink">
              <X className="size-3.5" strokeWidth={1.75} />
            </button>
          )}
        </label>
      </div>

      <div className="thin-scroll min-h-0 flex-1 overflow-y-auto px-1.5 pb-3">
        {q ? <SearchResults query={q} currentId={currentId} /> : <NoteTree currentId={currentId} />}
      </div>

      <LocalGraph currentId={currentId} open={localOpen} depth={localDepth} onOpen={onLocalOpen} onDepth={onLocalDepth} />
    </div>
  )
}

function SearchResults({ query, currentId }: { query: string; currentId: string | null }) {
  const ws = useWs()
  const hits = ws.model.fragments.filter((f) => matchesQuery(f.text, query) || (f.kind === 'keyword' && matchesQuery(f.body, query)))
  if (hits.length === 0) return <p className="px-2 py-2 text-[13px] text-ink-3">‘{query}’ 노트가 없어요.</p>
  return (
    <ul>
      {hits.map((f) => (
        <li key={f.id}>
          <NoteRow id={f.id} depth={0} active={f.id === currentId} />
        </li>
      ))}
    </ul>
  )
}

function NoteTree({ currentId }: { currentId: string | null }) {
  const ws = useWs()
  const structure = useMemo(() => buildStructure(ws.model), [ws.model])
  const inTree = useMemo(() => {
    const s = new Set<string>()
    const walk = (ns: TreeNode[]) => ns.forEach((n) => (s.add(n.id), walk(n.children)))
    walk(structure.trees)
    return s
  }, [structure])
  const loose = ws.model.fragments.filter((f) => f.kind === 'keyword' && !inTree.has(f.id)).sort((a, b) => a.text.localeCompare(b.text, 'ko'))
  const memos = ws.model.fragments.filter((f) => f.kind === 'thought').sort((a, b) => b.createdAt - a.createdAt)
  const tags = useMemo(() => tagTree(allTags(ws.model)), [ws.model])

  const pinned = ws.settings.pinned.filter((id) => ws.model.byId.has(id))

  return (
    <>
      {pinned.length > 0 && (
        <Group title="고정">
          {pinned.map((id) => (
            <NoteRow key={id} id={id} depth={0} active={id === currentId} pinned />
          ))}
        </Group>
      )}
      {structure.trees.length > 0 && (
        <Group title="개념 위계">
          {structure.trees.map((n) => (
            <TreeRow key={n.id} node={n} depth={0} currentId={currentId} />
          ))}
        </Group>
      )}
      {loose.length > 0 && (
        <Group title={structure.trees.length > 0 ? '분류 안 된 노트' : '개념 노트'}>
          {loose.map((f) => (
            <NoteRow key={f.id} id={f.id} depth={0} active={f.id === currentId} />
          ))}
        </Group>
      )}
      {memos.length > 0 && (
        <Group title="메모" defaultOpen={false}>
          {memos.map((f) => (
            <NoteRow key={f.id} id={f.id} depth={0} active={f.id === currentId} />
          ))}
        </Group>
      )}
      {tags.length > 0 && (
        <Group title="태그">
          {tags.map((n) => (
            <TagRow key={n.path} node={n} depth={0} />
          ))}
        </Group>
      )}
      {ws.model.fragments.length === 0 && <p className="px-2 py-2 text-[13px] text-ink-3">아직 노트가 없어요.</p>}
    </>
  )
}

/** 겹친 태그 나무 한 줄 (#연기론 › 스타니슬랍스키). 누르면 태그 모아 보기 */
function TagRow({ node, depth }: { node: TagNode; depth: number }) {
  const ws = useWs()
  const [open, setOpen] = useState(false)
  return (
    <>
      <div className="flex items-center" style={{ paddingLeft: depth * 14 }}>
        {node.children.length > 0 ? (
          <button
            type="button"
            aria-label={open ? `${node.name} 접기` : `${node.name} 펼치기`}
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
            className="grid size-6 shrink-0 place-items-center rounded text-ink-3 hover:bg-hover hover:text-ink"
          >
            <ChevronRight className={cn('size-3.5 transition-transform', open && 'rotate-90')} strokeWidth={1.75} />
          </button>
        ) : (
          <span className="size-6 shrink-0" />
        )}
        <button
          type="button"
          onClick={() => ws.open({ kind: 'tag', tag: node.path })}
          className="flex min-w-0 flex-1 items-center gap-1 rounded-md px-1 py-1 text-left text-[13px] text-ink-2 hover:bg-hover hover:text-ink"
        >
          <Hash className="size-3.5 shrink-0 text-ink-3" strokeWidth={1.75} aria-hidden />
          <span className="truncate">{node.name}</span>
          <span className="ml-auto pl-2 text-xs text-ink-3">{node.total}</span>
        </button>
      </div>
      {open && node.children.map((c) => <TagRow key={c.path} node={c} depth={depth + 1} />)}
    </>
  )
}

function Group({ title, defaultOpen = true, children }: { title: string; defaultOpen?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <section className="mt-1.5">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center gap-1 rounded-md px-1.5 py-1 text-xs font-semibold text-ink-3 hover:text-ink-2"
      >
        {open ? <ChevronDown className="size-3.5" strokeWidth={1.75} /> : <ChevronRight className="size-3.5" strokeWidth={1.75} />}
        {title}
      </button>
      {open && <div>{children}</div>}
    </section>
  )
}

function TreeRow({ node, depth, currentId }: { node: TreeNode; depth: number; currentId: string | null }) {
  const [open, setOpen] = useState(depth < 1)
  const has = node.children.length > 0
  return (
    <>
      <NoteRow
        id={node.id}
        depth={depth}
        active={node.id === currentId}
        toggle={has ? { open, onToggle: () => setOpen((v) => !v) } : undefined}
      />
      {has && open && node.children.map((c) => <TreeRow key={c.id} node={c} depth={depth + 1} currentId={currentId} />)}
    </>
  )
}

function NoteRow({
  id,
  depth,
  active,
  toggle,
  pinned = false,
}: {
  id: string
  depth: number
  active: boolean
  toggle?: { open: boolean; onToggle: () => void }
  /** '고정' 묶음 안: 풀기 버튼을 보인다 */
  pinned?: boolean
}) {
  const ws = useWs()
  const f = ws.model.byId.get(id)
  if (!f) return null
  const Icon = f.kind === 'thought' ? StickyNote : FileText
  return (
    <div
      className={cn('group flex h-7 items-center rounded-md pr-1.5 text-[13px]', active ? 'bg-accent-soft text-accent' : 'text-ink-2 hover:bg-hover hover:text-ink')}
      style={{ paddingLeft: `${0.25 + depth * 0.85}rem` }}
    >
      {toggle ? (
        <button
          type="button"
          onClick={toggle.onToggle}
          aria-label={toggle.open ? '접기' : '펼치기'}
          aria-expanded={toggle.open}
          className="flex size-5 shrink-0 items-center justify-center rounded text-ink-3 hover:text-ink"
        >
          {toggle.open ? <ChevronDown className="size-3.5" strokeWidth={1.75} /> : <ChevronRight className="size-3.5" strokeWidth={1.75} />}
        </button>
      ) : (
        <span className="w-5 shrink-0" />
      )}
      <button
        type="button"
        onClick={(e) => ws.open({ kind: 'note', id }, { newTab: e.metaKey || e.ctrlKey })}
        data-preview={id}
        className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
      >
        <Icon className={cn('size-3.5 shrink-0', active ? 'text-accent' : 'text-ink-3')} strokeWidth={1.75} aria-hidden />
        <span className="truncate">{fragmentLabel(f, 48)}</span>
      </button>
      {pinned && (
        <button
          type="button"
          onClick={() => ws.togglePin(id)}
          aria-label={`${fragmentLabel(f, 48)} 고정 풀기`}
          title="고정 풀기"
          className="flex size-5 shrink-0 items-center justify-center rounded text-ink-2 opacity-0 hover:bg-hover hover:text-ink focus-visible:opacity-100 group-hover:opacity-100"
        >
          <PinOff className="size-3.5" strokeWidth={1.75} />
        </button>
      )}
    </div>
  )
}

/** 가까운 연결 (로컬 그래프): 지금 보고 있는 노트에서 1~2단계 이웃 */
function LocalGraph({
  currentId,
  open,
  depth,
  onOpen,
  onDepth,
}: {
  currentId: string | null
  open: boolean
  depth: 1 | 2
  onOpen: (v: boolean) => void
  onDepth: (v: 1 | 2) => void
}) {
  const ws = useWs()
  const center = currentId && ws.model.byId.has(currentId) ? currentId : null
  const graph = useMemo(() => {
    if (!center || !open) return null
    const near = neighborhood(ws.model, center, depth)
    const all = buildGraph(ws.model, { memos: true, journals: false, isolated: true, meUid: ws.user.uid })
    return {
      nodes: all.nodes.filter((n) => near.has(n.id)),
      links: all.links.filter((l) => near.has(l.source) && near.has(l.target)),
    }
  }, [ws.model, ws.user.uid, center, depth, open])

  return (
    <section aria-label="가까운 연결" className="shrink-0 border-t border-line">
      <div className="flex h-9 items-center gap-1 pl-1.5 pr-2">
        <button
          type="button"
          onClick={() => onOpen(!open)}
          aria-expanded={open}
          className="flex flex-1 items-center gap-1 rounded-md px-1 py-1 text-xs font-semibold text-ink-3 hover:text-ink-2"
        >
          {open ? <ChevronDown className="size-3.5" strokeWidth={1.75} /> : <ChevronRight className="size-3.5" strokeWidth={1.75} />}
          가까운 연결
        </button>
        {open && (
          <div role="group" aria-label="어디까지 볼까요" className="flex shrink-0 rounded-md border border-line bg-raised p-0.5 text-[11px]">
            {([1, 2] as const).map((d) => (
              <button
                key={d}
                type="button"
                aria-pressed={depth === d}
                onClick={() => onDepth(d)}
                title={d === 1 ? '이 노트와 바로 이어진 노트만' : '이어진 노트에 이어진 노트까지'}
                className={cn('whitespace-nowrap rounded px-1.5 py-0.5', depth === d ? 'bg-accent-soft font-semibold text-accent' : 'text-ink-3 hover:text-ink')}
              >
                {d === 1 ? '바로 이어진' : '한 다리 건너'}
              </button>
            ))}
          </div>
        )}
      </div>
      {open && (
        <div className="relative h-56 border-t border-line bg-surface">
          {graph ? (
            <GraphCanvas
              nodes={graph.nodes}
              links={graph.links}
              selectedId={center}
              personColors={ws.filters.personColors}
              relationLabels={false}
              compact
              onNodeClick={(id) => ws.open({ kind: 'note', id })}
            />
          ) : (
            <p className="p-3 text-xs leading-relaxed text-ink-3">노트를 열거나 그래프에서 고르면, 그 노트와 가까운 연결이 여기 보여요.</p>
          )}
        </div>
      )}
    </section>
  )
}
