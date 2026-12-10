/**
 * 데이터의 원자 단위 (PRD.md 「데이터 구조」 참고)
 * - 조각: 키워드 또는 생각 하나
 * - 연결: 조각과 조각을 잇는 선, 누가 이었는지 포함
 * - 작성자와 시간: 누가 언제 만들고 바꿨는지
 * - 개념 노드: 같은 키워드는 팀 전체가 공유하는 하나의 조각으로 모인다
 */

export type FragmentKind = 'keyword' | 'thought'

export type Person = {
  uid: string
  name: string
}

/** 조각: 키워드 또는 생각 하나 */
export type Fragment = {
  id: string
  kind: FragmentKind
  text: string
  /** 키워드만: 같은 키워드를 하나로 모으는 기준값 (생각은 null) */
  key: string | null
  createdBy: Person
  createdAt: number
  updatedAt: number
  /** 같은 키워드를 던진 사람들 (uid → 이름). 생각은 작성자 한 명 */
  throwers: Record<string, string>
  /** 개념 노트(키워드)만: 본문. 안의 [[다른 개념]]이 링크가 된다. 스터디원 누구나 고친다 */
  body: string
  /** 본문을 마지막으로 고친 사람 (아직 아무도 안 고쳤으면 null) */
  updatedBy: Person | null
}

/**
 * 관계 종류. 방향이 있는 관계는 from → 다른 끝.
 * related: 그냥 이어짐 / includes: 포함함(상위 → 하위) / next: 다음 단계(앞 → 뒤)
 * influences: 영향을 줌 / develops: 발전시킴(바탕 → 발전한 것) / opposes: 대립함 / similar: 비슷함
 * 구조 보기는 includes로 위계를, next·develops·influences로 순서를 계산한다.
 */
export type Relation = 'related' | 'includes' | 'next' | 'influences' | 'develops' | 'opposes' | 'similar'

/** 연결: 조각과 조각을 잇는 선. a < b 순서로 저장한다 */
export type Link = {
  id: string
  a: string
  b: string
  createdBy: Person
  createdAt: number
  rel: Relation
  /** 방향이 있는 관계만: 화살표가 시작하는 끝 (a 또는 b) */
  from: string | null
}

export type MapData = {
  fragments: Fragment[]
  links: Link[]
}
