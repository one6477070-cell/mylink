import { otherEnd, type MapModel } from './graph'
import { displayThought, findWikiLinks, keywordId } from './keyword'
import { RELATIONS } from './relations'

/*
 * 그래프에 그릴 점과 선. 화면(그래프 뷰, 로컬 그래프)은 이것만 받는다.
 * - 점: 개념 노트, 메모, (켜면) 훈련 일지
 * - 선: 이은 선(관계), 본문 [[링크]](저장된 선이 없을 때만), 일지 → 개념
 */

export type GraphNode = {
  id: string
  label: string
  kind: 'note' | 'memo' | 'journal'
  degree: number
  isolated: boolean
  /** 일지·메모는 쓴 사람 색 */
  personColor: string | null
}

export type GraphLink = {
  id: string
  source: string
  target: string
  kind: 'link' | 'mention' | 'journal'
  /** 이은 사람 색 (사람 색 보기를 켰을 때만 쓴다) */
  personColor: string | null
  label: string
  arrow: boolean
  curvature: number
  tip: string
}

export type GraphOptions = {
  memos: boolean
  journals: boolean
  isolated: boolean
  meUid: string
}

export function buildGraph(model: MapModel, opt: GraphOptions): { nodes: GraphNode[]; links: GraphLink[] } {
  const nodes: GraphNode[] = []
  const links: GraphLink[] = []
  const keep = new Set<string>()
  const lonely = new Set(model.isolated.map((f) => f.id))

  for (const f of model.fragments) {
    if (f.kind === 'thought' && !opt.memos) continue
    const isolated = lonely.has(f.id)
    if (isolated && !opt.isolated) continue
    keep.add(f.id)
  }

  // 이은 선: 같은 두 노트를 여러 사람이 이으면 갈라져 휜다
  const groupSize = new Map<string, number>()
  for (const l of model.links) groupSize.set(`${l.a}|${l.b}`, (groupSize.get(`${l.a}|${l.b}`) ?? 0) + 1)
  const seen = new Map<string, number>()
  for (const l of model.links) {
    if (!keep.has(l.a) || !keep.has(l.b)) continue
    const pair = `${l.a}|${l.b}`
    const n = groupSize.get(pair) ?? 1
    const i = seen.get(pair) ?? 0
    seen.set(pair, i + 1)
    const r = RELATIONS[l.rel]
    const flip = r.directed && l.from === l.b
    const curve = n === 1 ? 0 : (i - (n - 1) / 2) * 0.3
    const who = l.createdBy.uid === opt.meUid ? '내가' : `${l.createdBy.name}님이`
    links.push({
      id: l.id,
      source: flip ? l.b : l.a,
      target: flip ? l.a : l.b,
      kind: 'link',
      personColor: model.colorOf(l.createdBy.uid),
      label: l.rel === 'related' ? '' : r.label,
      arrow: r.directed && l.from !== null,
      curvature: flip ? -curve : curve,
      tip: l.rel === 'related' ? `${who} 이음` : `${who} 이음 · ${r.label}`,
    })
  }
  for (const m of model.mentions) {
    if (!keep.has(m.from) || !keep.has(m.to)) continue
    if (groupSize.has(`${m.from}|${m.to}`) || groupSize.has(`${m.to}|${m.from}`)) continue
    links.push({
      id: `mention:${m.from}>${m.to}`,
      source: m.from,
      target: m.to,
      kind: 'mention',
      personColor: null,
      label: '',
      arrow: false,
      curvature: 0,
      tip: '본문 링크',
    })
  }

  const degree = new Map<string, number>()
  const bump = (id: string) => degree.set(id, (degree.get(id) ?? 0) + 1)

  if (opt.journals) {
    for (const j of model.journals) {
      const targets = findWikiLinks(j.body).map(keywordId).filter((id) => keep.has(id))
      if (targets.length === 0) continue
      const jid = `j:${j.id}`
      nodes.push({
        id: jid,
        label: `${j.date.slice(5).replace('-', '.')} ${j.createdBy.name}`,
        kind: 'journal',
        degree: 0,
        isolated: false,
        personColor: model.colorOf(j.createdBy.uid),
      })
      for (const t of targets) {
        links.push({
          id: `${jid}>${t}`,
          source: jid,
          target: t,
          kind: 'journal',
          personColor: model.colorOf(j.createdBy.uid),
          label: '',
          arrow: false,
          curvature: 0,
          tip: '훈련 일지',
        })
      }
    }
  }

  for (const l of links) {
    bump(l.source)
    bump(l.target)
  }
  for (const f of model.fragments) {
    if (!keep.has(f.id)) continue
    nodes.push({
      id: f.id,
      label: f.kind === 'thought' ? shorten(displayThought(f.text), 18) : f.text,
      kind: f.kind === 'thought' ? 'memo' : 'note',
      degree: degree.get(f.id) ?? 0,
      isolated: lonely.has(f.id),
      personColor: f.kind === 'thought' ? model.colorOf(f.createdBy.uid) : null,
    })
  }
  for (const n of nodes) if (n.kind === 'journal') n.degree = degree.get(n.id) ?? 0
  return { nodes, links }
}

/** 로컬 그래프: 지금 노트에서 depth 단계 안의 이웃만 */
export function neighborhood(model: MapModel, center: string, depth: number): Set<string> {
  const near = new Set([center])
  let frontier = [center]
  for (let d = 0; d < depth; d++) {
    const next: string[] = []
    for (const id of frontier) {
      const around = [
        ...(model.linksOf.get(id) ?? []).map((l) => otherEnd(l, id)),
        ...model.mentions.filter((m) => m.from === id).map((m) => m.to),
        ...model.mentions.filter((m) => m.to === id).map((m) => m.from),
      ]
      for (const o of around) {
        if (near.has(o)) continue
        near.add(o)
        next.push(o)
      }
    }
    frontier = next
  }
  return near
}

function shorten(s: string, max: number): string {
  return s.length > max ? `${s.slice(0, max - 1)}…` : s
}
