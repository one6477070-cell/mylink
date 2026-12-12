'use client'

import { forceCollide, forceX, forceY } from 'd3-force'
import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from 'react'
import ForceGraph2D, { type ForceGraphMethods, type LinkObject, type NodeObject } from 'react-force-graph-2d'
import { withAlpha } from '@/lib/colors'
import type { GraphLink, GraphNode } from '@/lib/graph-data'

/*
 * 옵시디언식 그래프 (react-force-graph-2d, canvas)
 * - 점 + 아래 이름표. 연결이 많을수록 점이 커진다
 * - 고르거나 올려 본 점은 강조색, 이웃만 밝게 나머지는 흐리게
 * - 선은 옅은 회색. '사람 색'을 켜면 이은 사람 색
 * - 물리 엔진이 위치를 점 객체에 적으므로, 같은 id의 객체를 캐시해서 다시 쓴다
 */

const FONT = '"Pretendard Variable", Pretendard, -apple-system, sans-serif'
const LIGHT = {
  note: '#8b817a',
  memo: '#b9afa8',
  text: '#3a3330',
  textDim: '#766c66',
  line: '#d2c8c1',
  link: '#bfb4ac',
  accent: '#4f53b8',
  bg: '#f6f1ed',
}
/** 어둡게 (globals.css의 html[data-theme='dark']와 같은 색) */
const DARK: typeof LIGHT = {
  note: '#a39a93',
  memo: '#716a65',
  text: '#ece7e3',
  textDim: '#9a928c',
  line: '#45413e',
  link: '#5a5450',
  accent: '#8f93ec',
  bg: '#222120',
}

/** 지금 화면이 어둡게인지 (내 화면 설정이 <html data-theme>을 바꾼다) */
function useDark(): boolean {
  const [dark, setDark] = useState(() => document.documentElement.dataset.theme === 'dark')
  useEffect(() => {
    const el = document.documentElement
    const mo = new MutationObserver(() => setDark(el.dataset.theme === 'dark'))
    mo.observe(el, { attributes: true, attributeFilter: ['data-theme'] })
    return () => mo.disconnect()
  }, [])
  return dark
}

type NodeData = GraphNode & { r: number }
type GNode = NodeObject<NodeData>
type GLink = LinkObject<NodeData, Omit<GraphLink, 'source' | 'target'>>

export type GraphControls = {
  focus: (id: string) => void
  fit: () => void
}

type Props = {
  nodes: GraphNode[]
  links: GraphLink[]
  selectedId: string | null
  /** 이것만 밝게 (구조 보기에서 '지도에서 보기') */
  highlight?: Set<string> | null
  personColors: boolean
  relationLabels: boolean
  /** 로컬 그래프: 작은 칸, 이름표 항상, 바뀔 때마다 맞춰 보기 */
  compact?: boolean
  onNodeClick: (id: string) => void
  onNodeOpen?: (id: string) => void
  onBackgroundClick?: () => void
  controlRef?: Ref<GraphControls>
}

export default function GraphCanvas({
  nodes,
  links,
  selectedId,
  highlight = null,
  personColors,
  relationLabels,
  compact = false,
  onNodeClick,
  onNodeOpen,
  onBackgroundClick,
  controlRef,
}: Props) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const fgRef = useRef<ForceGraphMethods<GNode, GLink> | undefined>(undefined)
  const cache = useRef(new Map<string, GNode>())
  const fitted = useRef(false)
  const lastClick = useRef<{ id: string; at: number } | null>(null)
  const [box, setBox] = useState({ w: 0, h: 0 })
  const [hoverId, setHoverId] = useState<string | null>(null)
  const C = useDark() ? DARK : LIGHT
  // 좁은 화면(휴대폰)에서는 이름표가 겹치기 쉬워서 더 가까이 가야 나온다
  const labelShift = box.w > 0 && box.w < 560 ? 0.3 : 0

  const graphData = useMemo(() => {
    const prev = cache.current
    const next = new Map<string, GNode>()
    const ns = nodes.map((n) => {
      const r = n.kind === 'journal' ? 3.2 : Math.min(compact ? 8 : 11, (n.kind === 'memo' ? 2.4 : 3.2) + Math.sqrt(n.degree) * 1.5)
      const old = prev.get(n.id)
      const node: GNode = old ? Object.assign(old, n, { r }) : { ...n, r }
      next.set(n.id, node)
      return node
    })
    // 새 점은 이어진 점 옆에서 나타나게
    for (const l of links) {
      const s = next.get(l.source)
      const t = next.get(l.target)
      if (!s || !t) continue
      if (s.x === undefined && t.x !== undefined) {
        s.x = t.x + 20
        s.y = (t.y ?? 0) + 20
      } else if (t.x === undefined && s.x !== undefined) {
        t.x = s.x + 20
        t.y = (s.y ?? 0) - 20
      }
    }
    cache.current = next
    return { nodes: ns, links: links.map((l) => ({ ...l })) }
  }, [nodes, links, compact])

  // 강조: 고른 점(없으면 올려 본 점)과 이웃
  const focusId = hoverId ?? selectedId
  const focusSet = useMemo(() => {
    if (!focusId) return highlight
    const set = new Set([focusId])
    for (const l of links) {
      if (l.source === focusId) set.add(l.target)
      if (l.target === focusId) set.add(l.source)
    }
    return set
  }, [focusId, links, highlight])

  useEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      setBox({ w: Math.round(width), h: Math.round(height) })
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const mounted = box.w > 0 && box.h > 0

  useEffect(() => {
    const fg = fgRef.current
    if (!fg) return
    fg.d3Force('charge')?.strength(compact ? -120 : -90)
    fg.d3Force('link')?.distance(compact ? 46 : 52)
    fg.d3Force('collide', forceCollide<GNode>((n) => n.r + 6).iterations(2))
    fg.d3Force('x', forceX<GNode>(0).strength(compact ? 0.08 : 0.045))
    fg.d3Force('y', forceY<GNode>(0).strength(compact ? 0.08 : 0.045))
    fg.d3ReheatSimulation()
  }, [mounted, compact])

  // 로컬 그래프는 가운데 노트가 바뀌면 다시 맞춘다
  useEffect(() => {
    if (compact) fitted.current = false
  }, [compact, nodes])

  useImperativeHandle(
    controlRef,
    () => ({
      focus(id) {
        const tryIt = (n: number) => {
          const fg = fgRef.current
          const node = cache.current.get(id)
          if (!fg || !node) return
          if (node.x === undefined) {
            if (n < 10) window.setTimeout(() => tryIt(n + 1), 100)
            return
          }
          fg.centerAt(node.x, node.y, 500)
          fg.zoom(Math.max(fg.zoom(), 1.6), 500)
        }
        tryIt(0)
      },
      fit() {
        fgRef.current?.zoomToFit(500, compact ? 24 : 60)
      },
    }),
    [compact],
  )

  const drawNode = useCallback(
    (node: GNode, ctx: CanvasRenderingContext2D, scale: number) => {
      if (node.x === undefined || node.y === undefined) return
      const dim = focusSet !== null && !focusSet.has(node.id)
      const isSel = node.id === selectedId
      const isHot = node.id === focusId
      const fill =
        isSel || isHot ? C.accent : node.kind === 'note' ? C.note : node.personColor && personColors ? node.personColor : node.kind === 'journal' ? node.personColor ?? C.memo : C.memo
      ctx.save()
      ctx.globalAlpha = dim ? 0.18 : 1
      ctx.beginPath()
      if (node.kind === 'journal') {
        const s = node.r * 1.7
        ctx.rect(node.x - s / 2, node.y - s / 2, s, s)
      } else ctx.arc(node.x, node.y, node.r, 0, Math.PI * 2)
      if (node.isolated) {
        ctx.fillStyle = C.bg
        ctx.fill()
        ctx.lineWidth = 1.2 / scale
        ctx.strokeStyle = C.note
        ctx.setLineDash([2 / scale, 2 / scale])
        ctx.stroke()
        ctx.setLineDash([])
      } else {
        ctx.fillStyle = fill
        ctx.fill()
      }
      if (isSel) {
        ctx.beginPath()
        ctx.arc(node.x, node.y, node.r + 3.5 / scale + 1, 0, Math.PI * 2)
        ctx.lineWidth = 1.5 / scale
        ctx.strokeStyle = withAlpha(C.accent, 0.45)
        ctx.stroke()
      }
      // 이름표: 가까이 볼수록, 또는 강조된 점만
      const near = focusSet?.has(node.id) && focusId !== null
      // 멀리서는 연결 많은 개념만, 가까이 갈수록 나머지와 메모 이름표가 나온다 (겹침 줄이기)
      const from = (node.kind === 'note' ? (node.degree >= 4 ? 0.45 : 0.85) : 1.25) + labelShift
      const zoomAlpha = compact ? (node.kind === 'note' ? 1 : 0) : Math.max(0, Math.min(1, (scale - from) / 0.35))
      const alpha = isHot || isSel ? 1 : near ? 0.95 : zoomAlpha
      if (alpha > 0.02) {
        // 화면에서 늘 같은 크기의 글자
        const size = compact ? 10.5 : 12
        ctx.globalAlpha = (dim ? 0.18 : 1) * alpha
        ctx.font = `${isSel || isHot ? 600 : node.kind === 'note' ? 500 : 400} ${size / scale}px ${FONT}`
        ctx.fillStyle = isSel || isHot ? C.text : node.kind === 'note' ? C.text : C.textDim
        ctx.textAlign = 'center'
        ctx.textBaseline = 'top'
        ctx.fillText(node.label, node.x, node.y + node.r + 3 / scale)
      }
      ctx.restore()
    },
    [focusSet, selectedId, focusId, personColors, compact, C, labelShift],
  )

  const paintHit = useCallback((node: GNode, color: string, ctx: CanvasRenderingContext2D) => {
    if (node.x === undefined || node.y === undefined) return
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.arc(node.x, node.y, node.r + 4, 0, Math.PI * 2)
    ctx.fill()
  }, [])

  const endId = (e: GLink['source']) => (typeof e === 'object' && e !== null ? String(e.id) : String(e))
  const touches = useCallback(
    (l: GLink) => focusId !== null && (endId(l.source) === focusId || endId(l.target) === focusId),
    [focusId],
  )
  const linkColor = useCallback(
    (l: GLink) => {
      const base = personColors && l.personColor ? l.personColor : l.kind === 'link' ? C.link : C.line
      if (touches(l)) return personColors && l.personColor ? l.personColor : C.accent
      if (focusSet && !(focusSet.has(endId(l.source)) && focusSet.has(endId(l.target)))) return withAlpha(base, 0.15)
      return l.kind === 'link' ? withAlpha(base, personColors ? 0.85 : 1) : withAlpha(base, 0.9)
    },
    [personColors, touches, focusSet, C],
  )
  const linkWidth = useCallback((l: GLink) => (touches(l) ? 1.8 : l.kind === 'link' ? 1.1 : 0.8), [touches])

  const drawLinkLabel = useCallback(
    (l: GLink, ctx: CanvasRenderingContext2D, scale: number) => {
      if (!relationLabels || !l.label) return
      if (!touches(l) && scale < 1.15) return
      if (focusSet && !touches(l)) return
      const s = l.source
      const t = l.target
      if (typeof s !== 'object' || typeof t !== 'object' || s?.x === undefined || t?.x === undefined) return
      const dx = t.x! - s.x
      const dy = t.y! - s.y!
      const a = Math.atan2(dy, dx) - Math.PI / 2
      const d = (Math.hypot(dx, dy) * l.curvature) / 2
      const x = (s.x + t.x!) / 2 + d * Math.cos(a)
      const y = (s.y! + t.y!) / 2 + d * Math.sin(a)
      const size = 10 / scale
      ctx.save()
      ctx.font = `500 ${size}px ${FONT}`
      const w = ctx.measureText(l.label).width + size * 0.8
      const h = size * 1.5
      ctx.fillStyle = C.bg
      ctx.beginPath()
      if (typeof ctx.roundRect === 'function') ctx.roundRect(x - w / 2, y - h / 2, w, h, h / 2)
      else ctx.rect(x - w / 2, y - h / 2, w, h)
      ctx.fill()
      ctx.fillStyle = touches(l) ? C.accent : C.textDim
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(l.label, x, y + size * 0.05)
      ctx.restore()
    },
    [relationLabels, touches, focusSet, C],
  )

  const handleClick = (n: GNode) => {
    const id = String(n.id)
    const now = Date.now()
    // 같은 점을 두 번 누르면(또는 이미 고른 점을 누르면) 연다
    if (onNodeOpen && (selectedId === id || (lastClick.current?.id === id && now - lastClick.current.at < 400))) {
      onNodeOpen(id)
      lastClick.current = null
      return
    }
    lastClick.current = { id, at: now }
    onNodeClick(id)
  }

  return (
    <div ref={wrapRef} className="absolute inset-0" role="img" aria-label="노트와 연결 그래프">
      {mounted && (
        <ForceGraph2D<NodeData, GraphLink>
          ref={fgRef}
          width={box.w}
          height={box.h}
          graphData={graphData}
          backgroundColor="rgba(0,0,0,0)"
          nodeId="id"
          nodeCanvasObject={drawNode}
          nodeCanvasObjectMode={() => 'replace'}
          nodePointerAreaPaint={paintHit}
          nodeLabel={() => ''}
          linkColor={linkColor}
          linkWidth={linkWidth}
          linkCurvature="curvature"
          linkDirectionalArrowLength={(l) => (l.arrow ? 3.5 : 0)}
          linkDirectionalArrowRelPos={0.62}
          linkDirectionalArrowColor={linkColor}
          linkCanvasObjectMode={() => 'after'}
          linkCanvasObject={drawLinkLabel}
          linkLabel={(l) => l.tip}
          linkHoverPrecision={5}
          onNodeHover={(n) => setHoverId(n ? String(n.id) : null)}
          onNodeClick={handleClick}
          onBackgroundClick={onBackgroundClick}
          onEngineStop={() => {
            if (fitted.current || !fgRef.current) return
            fitted.current = true
            fgRef.current.zoomToFit(400, compact ? 24 : 60)
          }}
          warmupTicks={compact ? 40 : 60}
          cooldownTicks={compact ? 80 : 140}
          d3VelocityDecay={0.32}
          minZoom={0.2}
          maxZoom={4}
          enableNodeDrag={!compact}
        />
      )}
    </div>
  )
}
