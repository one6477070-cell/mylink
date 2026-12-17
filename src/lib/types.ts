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
  /** 개념 노트만: 제목을 바꾸기 전 이름들. 예전 이름으로 쓴 [[링크]]도 이 노트로 이어진다 */
  aliases: string[]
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

/** 스터디 공유 캘린더의 일정. 누구나 올리고, 올린 사람만 고치고 지운다 */
export type CalEvent = {
  id: string
  /** 'YYYY-MM-DD' (서울 시간 기준 날짜) */
  date: string
  /** 'HH:MM' 또는 하루 종일이면 null */
  start: string | null
  end: string | null
  title: string
  place: string
  memo: string
  createdBy: Person
  createdAt: number
}

export type EventInput = Pick<CalEvent, 'date' | 'start' | 'end' | 'title' | 'place' | 'memo'>

/**
 * 훈련 일지(데일리 노트): 하루에 한 사람당 하나. id = 날짜__uid
 * 쓰기는 본인만, 읽기는 스터디원 모두. 본문의 [[개념]]은 그 노트의 백링크로 쌓인다
 */
export type Journal = {
  id: string
  date: string
  body: string
  createdBy: Person
  createdAt: number
  updatedAt: number
}

/**
 * 피드백 보관함: 훈련에서 주고받은 피드백 한 건. 일지와 따로 쌓인다.
 * 어떤 훈련이었는지는 링크로만 잇는다: 그날(date)의 받은 사람 일지, 고른 일정(eventId), 본문의 [[개념]].
 * 읽기는 스터디원 모두, 고치고 지우기는 쓴 사람만
 */
export type Feedback = {
  id: string
  date: string
  /** 받은 사람 */
  to: Person
  /** 어떤 훈련(캘린더 일정)이었는지. 없으면 null */
  eventId: string | null
  body: string
  createdBy: Person
  createdAt: number
  updatedAt: number
}

export type FeedbackInput = Pick<Feedback, 'date' | 'to' | 'eventId' | 'body'>

/**
 * 이야기거리 판(발제·담론)의 카드 종류.
 * question: 훈련하다 모르겠던 것 / issue: 작업에서 함께 맞춰 볼 소통 지점 / presentation: 맡아서 정리해 온 발제
 */
export type PostKind = 'question' | 'issue' | 'presentation'

/**
 * 이야기거리 판의 카드 한 장. 스터디 공통의 인박스라 그래프에는 나오지 않는다.
 * '노트로 만들기'를 누르면 title 이름의 개념 노트로 이어지고 noteId가 붙는다
 */
export type Post = {
  id: string
  kind: PostKind
  /** 핵심 키워드 (카드에 크게) */
  title: string
  date: string
  /** 어디서 나왔는지 (캘린더 일정). 없으면 null */
  eventId: string | null
  body: string
  /** 노트로 옮긴 개념 노트 id. 아직이면 null */
  noteId: string | null
  createdBy: Person
  createdAt: number
  updatedAt: number
}

export type PostInput = Pick<Post, 'kind' | 'title' | 'date' | 'eventId' | 'body'>

/** 배우 페이지: 한 사람당 하나 (id = uid). 형식 없이 자유롭게 쓴다. 본인만 고친다 */
export type Profile = {
  uid: string
  name: string
  body: string
  updatedAt: number
}

/** 스터디 매뉴얼: 스터디에 한 편. 누구나 고치고, 마지막으로 고친 사람이 남는다 */
export type Manual = {
  body: string
  updatedBy: Person | null
  updatedAt: number
  /** 운영진이 잠그면 운영진만 고친다 */
  locked: boolean
}

/** 한 줄 답글을 달 수 있는 곳: 이야기거리 카드, 피드백 */
export type ReplyTarget = 'post' | 'feedback'

/** 한 줄 답글. 고치지 않고, 쓴 사람만 지운다. 긴 대화는 스터디에서 직접 */
export type Reply = {
  id: string
  target: ReplyTarget
  targetId: string
  body: string
  createdBy: Person
  createdAt: number
}

/** 수정 이력: 덮어쓰기 전의 본문 한 판. by·at은 그 판을 쓴 사람과 때 */
export type Revision = {
  id: string
  body: string
  by: Person
  at: number
}

/** 고친 기록을 남기는 글: 개념 노트 본문, 스터디 매뉴얼 */
export type RevisionTarget = { kind: 'note'; id: string } | { kind: 'manual' }

export type TrashKind = 'note' | 'feedback' | 'post' | 'event'

/**
 * 휴지통: 지운 것을 그대로 보관해 되돌릴 수 있게 한다. 지운 사람만 보고 되돌린다.
 * data는 지우기 전 모습, links는 노트와 함께 끊긴 내 선
 */
export type TrashItem = {
  id: string
  kind: TrashKind
  /** 목록에 보일 이름 */
  label: string
  /** 원래 문서 id */
  targetId: string
  data: Record<string, unknown>
  links: Link[]
  deletedBy: Person
  deletedAt: number
}

export type MapData = {
  fragments: Fragment[]
  links: Link[]
  events: CalEvent[]
  journals: Journal[]
  feedback: Feedback[]
  posts: Post[]
  profiles: Profile[]
  manual: Manual | null
  /** 팀 멤버 (아직 아무것도 쓰지 않은 사람도 피드백을 받을 수 있게). name은 본인이 정한 이름 */
  members: Person[]
  replies: Reply[]
  /** 운영진 uid (콘솔에서 spaces/{id}.admins에 넣는다) */
  admins: string[]
  /** 일지·피드백을 이 날짜부터만 받았으면 그 날짜 ('YYYY-MM-DD'), 전부 받았으면 null */
  since: string | null
}
