import type { PushDevice, PushKind, PushMessage } from '../push'
import type { Settings } from '../settings'
import type { EventInput, FeedbackInput, MapData, Person, PostInput, Relation, ReplyTarget, Revision, RevisionTarget, TrashItem } from '../types'

export type Unsubscribe = () => void

/**
 * 고치는 동안 다른 사람이 먼저 저장했을 때. 화면은 이걸 받아 '그사이 ○○님이 고쳤어요'를 보여 준다.
 * base(고치기 시작할 때 본 updatedAt)를 넘긴 저장에서만 생긴다
 */
/**
 * 쓰는 대로 저장하므로, 저장할 때마다 이력을 남기면 너무 잘게 쪼개진다.
 * 다른 사람이 쓴 판이거나, 내가 쓴 지 10분이 지난 판일 때만 고친 기록으로 남긴다
 */
export function keepRevision(by: Person | null, at: number, user: Person): boolean {
  return !by || by.uid !== user.uid || Date.now() - at > 10 * 60 * 1000
}

export class EditConflict extends Error {
  constructor(
    readonly by: Person,
    readonly at: number,
  ) {
    super(`그사이 ${by.name}님이 고쳤어요. 새 글을 보고 다시 저장해 주세요.`)
    this.name = 'EditConflict'
  }
}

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

  /**
   * 지도 전체를 실시간으로 받는다.
   * since를 주면 훈련 일지와 피드백은 그 날짜부터만 받는다 (쌓일수록 느려지지 않게). null이면 전부
   */
  watchMap(cb: (data: MapData) => void, onError: (error: unknown) => void, opts?: { since?: string | null }): Unsubscribe

  /**
   * 내 화면 설정 (테마, 글자 크기, 고정 노트, 단축키 등). 계정마다 따로, 본인만 읽고 쓴다.
   * 아직 저장한 적이 없으면 null을 준다
   */
  watchSettings(user: Person, cb: (s: Settings | null) => void): Unsubscribe
  saveSettings(user: Person, s: Settings): Promise<void>

  /** 푸시 알림 (팀 모드만). 이 기기의 구독을 남기고, 받을 종류를 고르고, 끈다 */
  readonly pushReady: boolean
  getPushDevice(user: Person, id: string): Promise<PushDevice | null>
  savePushDevice(user: Person, d: PushDevice): Promise<void>
  setPushKinds(user: Person, id: string, kinds: PushKind[]): Promise<void>
  removePushDevice(user: Person, id: string): Promise<void>
  /** 다른 스터디원에게 알림 보내기 (실패해도 조용히 넘긴다) */
  notify(user: Person, m: PushMessage): Promise<void>

  /**
   * 구글 캘린더 구독 주소의 열쇠 (팀 모드만, 체험은 null). 없으면 만들고, 구독용 일정 사본을 새로 쓴다.
   * 일정을 더하거나 고치거나 지우면 사본도 저절로 새로 쓴다 (src/lib/ical.ts)
   */
  calendarFeed(user: Person): Promise<string | null>
  /** 운영진만: 구독 주소를 새로 만든다. 예전 주소는 더 이상 읽히지 않는다 */
  resetCalendarFeed(user: Person): Promise<string | null>

  /** 스터디에서 쓸 내 이름 바꾸기 (처음엔 구글 이름) */
  renameMe(user: Person, name: string): Promise<void>

  /**
   * 키워드를 던진다. 같은 키워드가 이미 있으면 새로 만들지 않고 그 조각으로 모인다.
   * asThrower가 false면(생각 안에서 [[언급]]만 한 경우) 던진 사람 목록에 넣지 않는다.
   */
  addKeyword(user: Person, label: string, opts?: { asThrower?: boolean }): Promise<string>
  addThought(user: Person, text: string): Promise<string>
  /**
   * 개념 노트 제목 바꾸기. 노트 id는 그대로 두고 예전 이름을 aliases에 남긴다
   * (예전 이름으로 쓴 [[링크]]도 계속 이어지게). 다른 노트가 이미 쓰는 이름이면 막는다.
   */
  renameNote(user: Person, id: string, title: string): Promise<void>

  /**
   * 두 조각을 잇는다. 방향이 있는 관계는 from → to.
   * 내가 이미 이은 두 조각이면 관계 종류만 바꾼다.
   */
  connect(user: Person, from: string, to: string, rel?: Relation): Promise<void>
  /** 내가 이은 선만 끊을 수 있다 */
  disconnect(user: Person, linkId: string): Promise<void>
  /** 내 조각과, 그 조각에 내가 이은 선을 함께 지운다. 휴지통에 넣고 그 id를 돌려준다 */
  removeFragment(user: Person, id: string): Promise<string>

  /**
   * 개념 노트 본문 고치기. 스터디원 누구나 고칠 수 있고, 마지막으로 고친 사람이 남는다.
   * 덮어쓰기 전 본문은 수정 이력으로 남긴다.
   * base를 주면, 그 뒤에 다른 사람이 고쳤을 때 저장하지 않고 EditConflict를 던진다
   */
  updateBody(user: Person, id: string, body: string, base?: number): Promise<void>

  /** 공유 캘린더. 올린 사람만 고치고 지운다 */
  addEvent(user: Person, input: EventInput): Promise<string>
  updateEvent(user: Person, id: string, input: EventInput): Promise<void>
  removeEvent(user: Person, id: string): Promise<string>

  /** 훈련 일지. 그날 내 일지를 만들거나 고친다. 빈 글이면 지운다 */
  saveJournal(user: Person, date: string, body: string): Promise<void>

  /** 피드백 보관함. 누구나 남기고, 쓴 사람만 고치고 지운다 */
  addFeedback(user: Person, input: FeedbackInput): Promise<string>
  updateFeedback(user: Person, id: string, input: FeedbackInput): Promise<void>
  removeFeedback(user: Person, id: string): Promise<string>

  /** 이야기거리 판. 누구나 올리고, 올린 사람만 고치고 지운다 */
  addPost(user: Person, input: PostInput): Promise<string>
  updatePost(user: Person, id: string, input: PostInput): Promise<void>
  removePost(user: Person, id: string): Promise<string>
  /** '노트로 만들기': 카드가 어느 개념 노트로 옮겨졌는지 적는다. 누구나 할 수 있다 */
  markPostNote(user: Person, id: string, noteId: string): Promise<void>

  /** 한 줄 답글 (카드·피드백). 쓴 사람만 지운다 */
  addReply(user: Person, target: ReplyTarget, targetId: string, body: string): Promise<string>
  removeReply(user: Person, id: string): Promise<void>

  /** 운영진만: 멤버 빼기, 매뉴얼 잠그기 */
  removeMember(user: Person, uid: string): Promise<void>
  setManualLock(user: Person, locked: boolean): Promise<void>

  /** 내 배우 페이지 저장 (본인 것만, 자유 형식) */
  saveProfile(user: Person, body: string): Promise<void>

  /** 스터디 매뉴얼 저장. 누구나 고친다. 수정 이력과 base는 updateBody와 같다 */
  saveManual(user: Person, body: string, base?: number): Promise<void>

  /** 고친 기록 (새것부터) */
  listRevisions(target: RevisionTarget): Promise<Revision[]>

  /** 휴지통: 내가 지운 것 (새것부터). 되돌리기, 영구히 지우기 */
  listTrash(user: Person): Promise<TrashItem[]>
  restoreTrash(user: Person, id: string): Promise<void>
  purgeTrash(user: Person, id: string): Promise<void>

  /** 체험 모드만: 예시를 지우고 빈 지도로 */
  clearDemo?(): void
  /** 체험 모드만: 예시 지도로 되돌리기 */
  resetDemo?(): void
}
