'use client'

import { ArrowDown, Plus, Waypoints, PencilLine } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input, inputClass } from '@/components/ui/input'
import { otherEnd, type MapModel } from '@/lib/graph'
import { neighborhood } from '@/lib/graph-data'
import { cleanKeyword, KEYWORD_MAX, keywordKey } from '@/lib/keyword'
import { buildStructure, type TreeNode } from '@/lib/structure'
import { cn } from '@/lib/utils'
import { TitleInput } from './rename'
import { useWs } from './context'

/*
 * 구조 보기: 상하 관계('포함')만으로 규정한다 (사용자 결정, 2026-12-11).
 * - 하위 개념을 가진 맨 위 개념 하나가 '시스템' 한 칸이 된다
 * - 칸 안의 형제 순서는 '다음 단계'로 정한다
 * - 영향·발전·대립·비슷함 같은 유기적 연결은 그래프 뷰가 맡는다. 여기서는 그 수만 보여 주고 그래프로 넘긴다
 */

/** 위계 밖의 연결(유기적 연결)로 이어진 상대 노트 */
function organicOf(model: MapModel, id: string): Set<string> {
  const out = new Set<string>()
  const family = new Set<string>()
  for (const l of model.linksOf.get(id) ?? []) {
    if (l.rel === 'includes' || l.rel === 'next') family.add(otherEnd(l, id))
    else out.add(otherEnd(l, id))
  }
  for (const m of model.mentions) {
    if (m.from === id) out.add(m.to)
    if (m.to === id) out.add(m.from)
  }
  // 위계(상위·하위·앞뒤 단계)로 이미 이어진 노트는 유기적 연결로 세지 않는다
  for (const f of family) out.delete(f)
  return out
}

function collect(n: TreeNode, into: Set<string>): Set<string> {
  into.add(n.id)
  n.children.forEach((c) => collect(c, into))
  return into
}

export function StructureView() {
  const ws = useWs()
  const structure = useMemo(() => buildStructure(ws.model), [ws.model])
  const inTree = useMemo(() => {
    const s = new Set<string>()
    structure.trees.forEach((t) => collect(t, s))
    return s
  }, [structure])
  const loose = ws.model.fragments.filter((f) => f.kind === 'keyword' && !inTree.has(f.id)).sort((a, b) => a.text.localeCompare(b.text, 'ko'))

  return (
    <div className="thin-scroll h-full overflow-auto">
      <div className="px-5 pb-24 pt-6 md:px-10">
        <h1 className="text-2xl font-bold tracking-tight text-ink">구조 보기</h1>
        <p className="mt-1 max-w-2xl text-sm leading-relaxed text-ink-2">
          시스템마다 한 칸이에요. 칸 안은 상위·하위 관계로만 정리하고, 이론 사이의 유기적인 연결은 그래프 뷰에서 봐요.
          <span className="ml-1 inline-flex items-center gap-0.5 align-middle text-accent">
            <Waypoints className="size-3.5" strokeWidth={1.75} aria-hidden />3
          </span>
          처럼 표시된 개념은 다른 이론과 이어져 있어요. 누르면 그래프로 넘어가요.
        </p>

        <div className="mt-6 grid grid-cols-[repeat(auto-fill,minmax(17.5rem,1fr))] items-start gap-4">
          {structure.trees.map((t) => (
            <SystemCard key={t.id} root={t} />
          ))}
          <NewSystemCard />
          {loose.length > 0 && <LooseCard ids={loose.map((f) => f.id)} roots={structure.trees.map((t) => t.id)} />}
        </div>
      </div>
    </div>
  )
}

/** 시스템 한 칸: 맨 위 개념과 그 아래 위계 */
function SystemCard({ root }: { root: TreeNode }) {
  const ws = useWs()
  const ids = collect(root, new Set())
  const f = ws.model.byId.get(root.id)
  if (!f) return null
  return (
    <section aria-label={`${f.text} 칸`} className="flex flex-col rounded-xl border border-line bg-raised shadow-[0_1px_2px_rgb(var(--shadow)/0.05)]">
      <header className="flex items-start gap-2 border-b border-line px-4 pb-2.5 pt-3">
        <div className="min-w-0 flex-1">
          <button type="button" onClick={() => ws.open({ kind: 'note', id: f.id })} className="text-left text-base font-semibold leading-snug text-ink hover:text-accent">
            {f.text}
          </button>
          <p className="text-xs text-ink-3">하위 개념 {ids.size - 1}</p>
        </div>
        <Button
          size="icon"
          variant="ghost"
          aria-label={`그래프에서 ${f.text} 칸만 보기`}
          title="그래프에서 이 칸만 보기"
          onClick={() => {
            ws.setHighlight({ ids, label: f.text })
            ws.open({ kind: 'graph' })
          }}
        >
          <Waypoints />
        </Button>
      </header>
      <div className="px-3 pb-3 pt-2">
        <Branch nodes={root.children} depth={0} />
        <AddChild parentId={root.id} label="하위 개념 더하기" />
      </div>
    </section>
  )
}

/** 한 단계의 형제들. '다음 단계'로 이어진 형제는 번호와 아래 화살표 */
function Branch({ nodes, depth }: { nodes: TreeNode[]; depth: number }) {
  const numbers = new Map<string, number>()
  nodes.forEach((n, i) => {
    const linkedNext = nodes[i + 1]?.afterPrev
    if (n.afterPrev || linkedNext) numbers.set(n.id, n.afterPrev ? (numbers.get(nodes[i - 1].id) ?? 1) + 1 : 1)
  })
  if (nodes.length === 0) return null
  return (
    <ol className={cn('flex flex-col', depth > 0 && 'ml-3 border-l border-line-strong pl-3')}>
      {nodes.map((n) => (
        <li key={n.id}>
          {n.afterPrev && (
            <span aria-label="다음 단계" className="flex h-4 items-center pl-[0.3rem] text-ink-3">
              <ArrowDown className="size-3.5" strokeWidth={1.75} />
            </span>
          )}
          <Row node={n} number={numbers.get(n.id)} />
          {n.children.length > 0 && <Branch nodes={n.children} depth={depth + 1} />}
        </li>
      ))}
    </ol>
  )
}

function Row({ node, number }: { node: TreeNode; number?: number }) {
  const ws = useWs()
  const [adding, setAdding] = useState(false)
  const [renaming, setRenaming] = useState(false)
  const f = ws.model.byId.get(node.id)
  if (!f) return null
  const organic = organicOf(ws.model, node.id)
  return (
    <>
      <div className="group flex min-h-8 items-center gap-1.5 rounded-md pr-1 hover:bg-hover">
        {number !== undefined ? (
          <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-accent-soft text-[11px] font-semibold text-accent">{number}</span>
        ) : (
          <span className="ml-1.5 size-1.5 shrink-0 rounded-full bg-ink-3/60" aria-hidden />
        )}
        {renaming ? (
          <TitleInput id={f.id} onDone={() => setRenaming(false)} />
        ) : (
          <button type="button" onClick={() => ws.open({ kind: 'note', id: f.id })} onDoubleClick={() => setRenaming(true)} className="min-w-0 flex-1 truncate py-1 text-left text-sm text-ink hover:text-accent">
            {f.text}
          </button>
        )}
        {organic.size > 0 && (
          <button
            type="button"
            title={`다른 이론과 ${organic.size}곳 이어져 있어요. 그래프에서 보기`}
            aria-label={`${f.text}의 유기적 연결 ${organic.size}개를 그래프에서 보기`}
            onClick={() => {
              ws.select(f.id)
              ws.setHighlight({ ids: neighborhood(ws.model, f.id, 1), label: `${f.text} 주변` })
              ws.open({ kind: 'graph' })
            }}
            className="flex shrink-0 items-center gap-0.5 rounded px-1 py-0.5 text-xs text-accent hover:bg-accent-soft"
          >
            <Waypoints className="size-3.5" strokeWidth={1.75} aria-hidden />
            {organic.size}
          </button>
        )}
        {!renaming && (
          <button
            type="button"
            aria-label={`${f.text} 제목 바꾸기`}
            title="제목 바꾸기"
            onClick={() => setRenaming(true)}
            className="flex size-6 shrink-0 items-center justify-center rounded text-ink-3 opacity-0 hover:text-ink focus-visible:opacity-100 group-hover:opacity-100 max-md:opacity-100"
          >
            <PencilLine className="size-3.5" strokeWidth={1.75} />
          </button>
        )}
        <button
          type="button"
          aria-label={`${f.text} 아래에 하위 개념 더하기`}
          title="하위 개념 더하기"
          onClick={() => setAdding((v) => !v)}
          className="flex size-6 shrink-0 items-center justify-center rounded text-ink-3 opacity-0 hover:text-ink focus-visible:opacity-100 group-hover:opacity-100 max-md:opacity-100"
        >
          <Plus className="size-3.5" strokeWidth={1.75} />
        </button>
      </div>
      {adding && (
        <div className="ml-3 border-l border-line-strong pl-3">
          <AddChild parentId={f.id} label={`${f.text}의 하위 개념`} autoOpen onDone={() => setAdding(false)} />
        </div>
      )}
    </>
  )
}

/** 하위 개념 더하기: 있는 개념이면 그 노트를, 없으면 새로 던져서 '포함'으로 잇는다 */
function AddChild({ parentId, label, autoOpen = false, onDone }: { parentId: string; label: string; autoOpen?: boolean; onDone?: () => void }) {
  const ws = useWs()
  const [open, setOpen] = useState(autoOpen)
  const [text, setText] = useState('')
  const options = ws.model.fragments.filter((f) => f.kind === 'keyword' && f.id !== parentId)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const name = cleanKeyword(text)
    if (!keywordKey(name)) return
    const ok = await ws.run(async () => {
      const id = ws.model.byId.has(ws.model.idOf(name)) ? ws.model.idOf(name) : await ws.store.addKeyword(ws.user, name, { asThrower: true })
      if (id === parentId) throw new Error('자기 자신을 하위 개념으로 넣을 수 없어요.')
      await ws.store.connect(ws.user, parentId, id, 'includes')
    }, '이었어요')
    if (ok) {
      setText('')
      if (onDone) onDone()
    }
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="mt-1 flex h-8 w-full items-center gap-1.5 rounded-md px-1.5 text-[13px] text-ink-3 hover:bg-hover hover:text-ink">
        <Plus className="size-3.5" strokeWidth={1.75} aria-hidden />
        {label}
      </button>
    )
  }
  const listId = `children-of-${parentId}`
  return (
    <form onSubmit={submit} className="mt-1 flex items-center gap-1.5 py-0.5">
      <Input
        autoFocus
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            setOpen(autoOpen)
            onDone?.()
          }
        }}
        list={listId}
        maxLength={KEYWORD_MAX}
        placeholder="개념 이름"
        aria-label={label}
        className="h-8"
      />
      <datalist id={listId}>
        {options.map((f) => (
          <option key={f.id} value={f.text} />
        ))}
      </datalist>
      <Button type="submit" size="sm" disabled={!keywordKey(text)}>
        잇기
      </Button>
    </form>
  )
}

/** 새 칸: 시스템 이름과 첫 하위 개념을 함께 적으면 칸이 생긴다 */
function NewSystemCard() {
  const ws = useWs()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [child, setChild] = useState('')

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const top = cleanKeyword(name)
    const sub = cleanKeyword(child)
    if (!keywordKey(top) || !keywordKey(sub)) return
    const ok = await ws.run(async () => {
      const ensure = async (label: string) => (ws.model.byId.has(ws.model.idOf(label)) ? ws.model.idOf(label) : ws.store.addKeyword(ws.user, label, { asThrower: true }))
      const a = await ensure(top)
      const b = await ensure(sub)
      if (a === b) throw new Error('시스템과 하위 개념의 이름이 같아요.')
      await ws.store.connect(ws.user, a, b, 'includes')
    }, '새 칸을 만들었어요')
    if (ok) {
      setName('')
      setChild('')
      setOpen(false)
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex min-h-28 flex-col items-start justify-center gap-1 rounded-xl border border-dashed border-line-strong px-4 py-4 text-left text-ink-2 hover:border-accent hover:text-accent"
      >
        <span className="flex items-center gap-1.5 font-semibold">
          <Plus className="size-4" strokeWidth={1.75} aria-hidden /> 새 칸
        </span>
        <span className="text-xs text-ink-3">하나의 시스템이나 방법론을 칸으로 세워요</span>
      </button>
    )
  }
  return (
    <form onSubmit={submit} className="space-y-2 rounded-xl border border-dashed border-accent bg-raised p-4">
      <p className="text-sm font-semibold text-ink">새 칸</p>
      <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={KEYWORD_MAX} placeholder="시스템 이름 (예: 체호프 테크닉)" aria-label="시스템 이름" className="h-8" />
      <Input value={child} onChange={(e) => setChild(e.target.value)} maxLength={KEYWORD_MAX} placeholder="첫 하위 개념 (예: 상상의 중심)" aria-label="첫 하위 개념" className="h-8" />
      <div className="flex gap-1.5">
        <Button type="submit" size="sm" disabled={!keywordKey(name) || !keywordKey(child)}>
          만들기
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
          그만두기
        </Button>
      </div>
    </form>
  )
}

/** 아직 어느 칸에도 없는 개념: 칸에 넣거나, 그래프에서만 두거나 */
function LooseCard({ ids, roots }: { ids: string[]; roots: string[] }) {
  const ws = useWs()
  return (
    <section aria-label="아직 칸에 없는 개념" className="rounded-xl border border-dashed border-line-strong p-4">
      <p className="text-sm font-semibold text-ink">아직 칸에 없는 개념 {ids.length}</p>
      <p className="mt-0.5 text-xs leading-relaxed text-ink-3">시스템에 속하면 칸에 넣고, 여러 이론을 잇는 개념이면 그래프에만 둬도 돼요.</p>
      <ul className="mt-2 space-y-1">
        {ids.map((id) => {
          const f = ws.model.byId.get(id)
          if (!f) return null
          return (
            <li key={id} className="flex items-center gap-1.5">
              <button type="button" onClick={() => ws.open({ kind: 'note', id })} className="min-w-0 flex-1 truncate rounded-md px-1.5 py-1 text-left text-sm text-ink-2 hover:bg-hover hover:text-ink">
                {f.text}
              </button>
              {roots.length > 0 && (
                <select
                  aria-label={`${f.text}을 넣을 칸`}
                  value=""
                  onChange={(e) => {
                    const parent = e.target.value
                    if (parent) void ws.run(() => ws.store.connect(ws.user, parent, id, 'includes'), '이었어요')
                  }}
                  className={cn(inputClass, 'h-7 w-auto max-w-[8.5rem] px-1.5 text-xs md:text-xs')}
                >
                  <option value="">칸에 넣기</option>
                  {roots.map((r) => (
                    <option key={r} value={r}>
                      {ws.model.byId.get(r)?.text}
                    </option>
                  ))}
                </select>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
