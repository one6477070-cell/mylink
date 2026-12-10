import type { MapModel } from './graph'
import { FLOW_RELATIONS } from './relations'
import type { Link } from './types'

/*
 * 구조 보기(시각 MOC): 따로 목차를 쓰지 않고, 이어 둔 관계에서 계산한다.
 * - 위계: '포함'(상위 → 하위) 관계로 만든 나무
 * - 순서: 형제 사이의 '다음 단계' 관계로 줄을 세운다
 * - 흐름: '다음 단계'·'발전'·'영향'을 따라 몇 번째 단계인지 계산한 계보
 * 여러 사람이 같은 관계를 이어도 하나로 센다.
 */

export type TreeNode = {
  id: string
  children: TreeNode[]
  /** 바로 앞 형제와 '다음 단계'로 이어져 있으면 true (화살표로 잇는다) */
  afterPrev: boolean
}

export type FlowEdge = { from: string; to: string; rel: Link['rel'] }

export type Structure = {
  trees: TreeNode[]
  /** 흐름의 단계별 노트. 0단계가 시작점 */
  layers: string[][]
  /** 흐름에서 이 노트로 들어오는 관계 */
  flowIn: Map<string, FlowEdge[]>
  /** 위계에도 흐름에도 들어가지 않은 개념 노트 */
  loose: string[]
}

function directedEdges(model: MapModel, rels: Link['rel'][]): FlowEdge[] {
  const seen = new Set<string>()
  const out: FlowEdge[] = []
  for (const l of model.links) {
    if (!rels.includes(l.rel) || !l.from) continue
    const to = l.from === l.a ? l.b : l.a
    const key = `${l.from}>${to}>${l.rel}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push({ from: l.from, to, rel: l.rel })
  }
  return out
}

/** 'next' 관계로 형제 줄 세우기. 이어지지 않은 형제는 먼저 만든 순서 */
function orderSiblings(ids: string[], next: Map<string, Set<string>>, createdAt: (id: string) => number) {
  const set = new Set(ids)
  const indeg = new Map(ids.map((id) => [id, 0]))
  for (const id of ids) for (const t of next.get(id) ?? []) if (set.has(t)) indeg.set(t, (indeg.get(t) ?? 0) + 1)
  const byTime = (x: string, y: string) => createdAt(x) - createdAt(y)
  const ready = ids.filter((id) => indeg.get(id) === 0).sort(byTime)
  const ordered: string[] = []
  while (ready.length) {
    const id = ready.shift()!
    ordered.push(id)
    const after = [...(next.get(id) ?? [])].filter((t) => set.has(t)).sort(byTime)
    for (const t of after) {
      indeg.set(t, indeg.get(t)! - 1)
      // 바로 다음 단계가 이어서 오도록 앞에 넣는다
      if (indeg.get(t) === 0) ready.unshift(t)
    }
  }
  // 순환이 있으면 남은 것은 시간 순서로 뒤에
  for (const id of ids.slice().sort(byTime)) if (!ordered.includes(id)) ordered.push(id)
  return ordered
}

export function buildStructure(model: MapModel): Structure {
  const createdAt = (id: string) => model.byId.get(id)?.createdAt ?? 0
  const notes = model.fragments.filter((f) => f.kind === 'keyword').map((f) => f.id)

  // 위계
  const includes = directedEdges(model, ['includes'])
  const childrenOf = new Map<string, string[]>()
  const hasParent = new Set<string>()
  for (const e of includes) {
    childrenOf.set(e.from, [...(childrenOf.get(e.from) ?? []), e.to])
    hasParent.add(e.to)
  }
  const next = new Map<string, Set<string>>()
  for (const e of directedEdges(model, ['next'])) next.set(e.from, (next.get(e.from) ?? new Set()).add(e.to))

  const grow = (ids: string[], path: Set<string>): TreeNode[] => {
    const ordered = orderSiblings(ids, next, createdAt)
    return ordered
      .filter((id) => !path.has(id)) // 순환 방지
      .map((id, i, arr) => {
        const inner = new Set(path).add(id)
        return {
          id,
          children: grow(childrenOf.get(id) ?? [], inner),
          afterPrev: i > 0 && (next.get(arr[i - 1])?.has(id) ?? false),
        }
      })
  }
  let roots = [...childrenOf.keys()].filter((id) => !hasParent.has(id))
  // 모두가 서로를 포함하는 순환뿐이면 가장 먼저 만든 것을 뿌리로
  if (roots.length === 0 && childrenOf.size > 0) roots = [[...childrenOf.keys()].sort((x, y) => createdAt(x) - createdAt(y))[0]]
  const trees = grow(roots, new Set())

  // 흐름: 가장 긴 경로로 단계 매기기 (순환은 노드 수만큼만 돌고 멈춘다)
  const flow = directedEdges(model, FLOW_RELATIONS)
  const flowIn = new Map<string, FlowEdge[]>()
  const inFlow = new Set<string>()
  for (const e of flow) {
    flowIn.set(e.to, [...(flowIn.get(e.to) ?? []), e])
    inFlow.add(e.from).add(e.to)
  }
  const layer = new Map([...inFlow].map((id) => [id, 0]))
  for (let round = 0; round < inFlow.size; round++) {
    let changed = false
    for (const e of flow) {
      const want = layer.get(e.from)! + 1
      if (want > layer.get(e.to)! && want < inFlow.size) {
        layer.set(e.to, want)
        changed = true
      }
    }
    if (!changed) break
  }
  const layers: string[][] = []
  for (const [id, n] of layer) (layers[n] ??= []).push(id)
  const compact = layers.filter(Boolean).map((ids) => ids.sort((x, y) => createdAt(x) - createdAt(y)))

  const inTree = new Set<string>()
  const walk = (ns: TreeNode[]) => ns.forEach((n) => (inTree.add(n.id), walk(n.children)))
  walk(trees)

  return {
    trees,
    layers: compact,
    flowIn,
    loose: notes.filter((id) => !inTree.has(id) && !inFlow.has(id)),
  }
}

/** 구조에 들어간 모든 노트 (지도에서 이것만 밝게 볼 때) */
export function structureIds(s: Structure, tab: 'tree' | 'flow'): Set<string> {
  const ids = new Set<string>()
  if (tab === 'flow') s.layers.flat().forEach((id) => ids.add(id))
  else {
    const walk = (ns: TreeNode[]) => ns.forEach((n) => (ids.add(n.id), walk(n.children)))
    walk(s.trees)
  }
  return ids
}
