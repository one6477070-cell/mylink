import type { EventInput, FeedbackInput, MapData, Person, PostInput, Relation } from '../types'

export type Unsubscribe = () => void

/**
 * 화면이 데이터에 닿는 유일한 출입구.
 * 체험 모드(demo-store)와 팀 모드(firebase-store)가 같은 약속을 지킨다.
 * 기능을 더하면 두 저장소 모두에 구현한다.
 */
export interface MapStore {
  readonly mode: 'demo' | 'team'

  watchUser(cb: (user: Person | null) => void): Unsubscribe
  signIn(): Promise<void>
  signOut(): Promise<void>

  /** 팀 자료는 멤버만 본다. 멤버는 초대 코드로 들어온다 */
  isMember(user: Person): Promise<boolean>
  join(user: Person, code: string): Promise<void>

  /** 지도 전체를 실시간으로 받는다 */
  watchMap(cb: (data: MapData) => void, onError: (error: unknown) => void): Unsubscribe

  /**
   * 키워드를 던진다. 같은 키워드가 이미 있으면 새로 만들지 않고 그 조각으로 모인다.
   * asThrower가 false면(생각 안에서 [[언급]]만 한 경우) 던진 사람 목록에 넣지 않는다.
   */
  addKeyword(user: Person, label: string, opts?: { asThrower?: boolean }): Promise<string>
  addThought(user: Person, text: string): Promise<string>

  /**
   * 두 조각을 잇는다. 방향이 있는 관계는 from → to.
   * 내가 이미 이은 두 조각이면 관계 종류만 바꾼다.
   */
  connect(user: Person, from: string, to: string, rel?: Relation): Promise<void>
  /** 내가 이은 선만 끊을 수 있다 */
  disconnect(user: Person, linkId: string): Promise<void>
  /** 내 조각과, 그 조각에 내가 이은 선을 함께 지운다 */
  removeFragment(user: Person, id: string): Promise<void>

  /** 개념 노트 본문 고치기. 스터디원 누구나 고칠 수 있고, 마지막으로 고친 사람이 남는다 */
  updateBody(user: Person, id: string, body: string): Promise<void>

  /** 공유 캘린더. 올린 사람만 고치고 지운다 */
  addEvent(user: Person, input: EventInput): Promise<string>
  updateEvent(user: Person, id: string, input: EventInput): Promise<void>
  removeEvent(user: Person, id: string): Promise<void>

  /** 훈련 일지. 그날 내 일지를 만들거나 고친다. 빈 글이면 지운다 */
  saveJournal(user: Person, date: string, body: string): Promise<void>

  /** 피드백 보관함. 누구나 남기고, 쓴 사람만 고치고 지운다 */
  addFeedback(user: Person, input: FeedbackInput): Promise<string>
  updateFeedback(user: Person, id: string, input: FeedbackInput): Promise<void>
  removeFeedback(user: Person, id: string): Promise<void>

  /** 이야기거리 판. 누구나 올리고, 올린 사람만 고치고 지운다 */
  addPost(user: Person, input: PostInput): Promise<string>
  updatePost(user: Person, id: string, input: PostInput): Promise<void>
  removePost(user: Person, id: string): Promise<void>
  /** '노트로 만들기': 카드가 어느 개념 노트로 옮겨졌는지 적는다. 누구나 할 수 있다 */
  markPostNote(user: Person, id: string, noteId: string): Promise<void>

  /** 내 배우 페이지 저장 (본인 것만, 자유 형식) */
  saveProfile(user: Person, body: string): Promise<void>

  /** 스터디 매뉴얼 저장. 누구나 고친다 */
  saveManual(user: Person, body: string): Promise<void>

  /** 체험 모드만: 예시를 지우고 빈 지도로 */
  clearDemo?(): void
  /** 체험 모드만: 예시 지도로 되돌리기 */
  resetDemo?(): void
}
