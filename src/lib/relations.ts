import type { Link, Relation } from './types'

/**
 * 관계 종류. 색은 '누가'만 뜻하므로 관계는 글자와 화살표로만 구분한다.
 * out·in: 지금 보는 노트에서 본 '상대 노트의 자리'. out은 지금 노트가 화살표의 시작일 때
 */
export const RELATIONS: Record<Relation, { label: string; directed: boolean; out: string; in: string }> = {
  related: { label: '이어짐', directed: false, out: '이어짐', in: '이어짐' },
  includes: { label: '포함', directed: true, out: '하위 개념', in: '상위 개념' },
  next: { label: '다음 단계', directed: true, out: '다음 단계', in: '앞 단계' },
  influences: { label: '영향', directed: true, out: '영향 받은 쪽', in: '영향 준 쪽' },
  develops: { label: '발전', directed: true, out: '이어받아 발전시킨 쪽', in: '바탕' },
  opposes: { label: '대립', directed: false, out: '대립함', in: '대립함' },
  similar: { label: '비슷함', directed: false, out: '비슷함', in: '비슷함' },
}

export const RELATION_ORDER: Relation[] = ['related', 'includes', 'next', 'influences', 'develops', 'opposes', 'similar']

/** 구조 보기의 '흐름'(순서)에 쓰는 관계 */
export const FLOW_RELATIONS: Relation[] = ['next', 'develops', 'influences']

/** 저장된 값이 이상하면 '이어짐'으로 */
export function toRelation(v: unknown): Relation {
  return typeof v === 'string' && v in RELATIONS ? (v as Relation) : 'related'
}

/** 지금 보는 노트에서 본 상대의 자리 (예: '영향 받은 쪽') */
export function relationFrom(link: Link, id: string): string {
  const r = RELATIONS[link.rel]
  if (!r.directed || !link.from) return r.label
  return link.from === id ? r.out : r.in
}

/** 화살표 방향: 이 노트에서 나가면 →, 들어오면 ←, 방향이 없으면 — */
export function arrowFrom(link: Link, id: string): '→' | '←' | '—' {
  if (!RELATIONS[link.rel].directed || !link.from) return '—'
  return link.from === id ? '→' : '←'
}
