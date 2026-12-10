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

/** 발제·담론 모음의 종류: 발제 / 자료(책·기사·영상) / 토론 기록 */
export type PostKind = 'presentation' | 'source' | 'discussion'

/** 발제·담론 한 건. 본문의 [[개념]]은 그 개념 노트의 백링크로 쌓인다 */
export type Post = {
  id: string
  kind: PostKind
  title: string
  date: string
  /** 출처 링크 (없으면 빈 글자) */
  url: string
  body: string
  createdBy: Person
  createdAt: number
  updatedAt: number
}

export type PostInput = Pick<Post, 'kind' | 'title' | 'date' | 'url' | 'body'>

/** 배우 페이지: 한 사람당 하나 (id = uid). 본인만 고친다 */
export type Profile = {
  uid: string
  name: string
  /** 한 줄 소개 */
  headline: string
  body: string
  updatedAt: number
}

export type ProfileInput = Pick<Profile, 'headline' | 'body'>

/** 스터디 매뉴얼: 스터디에 한 편. 누구나 고치고, 마지막으로 고친 사람이 남는다 */
export type Manual = {
  body: string
  updatedBy: Person | null
  updatedAt: number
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
  /** 팀 멤버 (아직 아무것도 쓰지 않은 사람도 피드백을 받을 수 있게) */
  members: Person[]
}
