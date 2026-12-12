import { BODY_MAX } from './keyword'
import type { FeedbackInput, PostInput, PostKind } from './types'

/** 이야기거리 카드 종류의 화면 이름 */
export const POST_KINDS: Record<PostKind, { label: string; hint: string }> = {
  question: { label: '질문', hint: '훈련하다 모르겠던 것' },
  issue: { label: '소통 지점', hint: '작업에서 함께 맞춰 볼 것' },
  presentation: { label: '발제', hint: '맡아서 정리해 온 글' },
}

export const POST_KIND_LIST: PostKind[] = ['question', 'issue', 'presentation']

export function toPostKind(v: unknown): PostKind {
  return v === 'issue' || v === 'presentation' ? v : 'question'
}

const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v)

/** 피드백 입력값 정리 (팀 모드와 같은 규칙) */
export function cleanFeedback(input: FeedbackInput): FeedbackInput {
  if (!isDate(input.date)) throw new Error('날짜를 골라 주세요.')
  if (!input.to?.uid) throw new Error('피드백을 받은 사람을 골라 주세요.')
  const body = input.body.slice(0, BODY_MAX)
  if (!body.trim()) throw new Error('피드백 내용을 적어 주세요.')
  return {
    date: input.date,
    to: { uid: input.to.uid, name: input.to.name.slice(0, 40) },
    eventId: input.eventId || null,
    body,
  }
}

/** 이야기거리 입력값 정리 */
export function cleanPost(input: PostInput): PostInput {
  const title = input.title.trim().replace(/\s+/g, ' ').slice(0, 60)
  if (!title) throw new Error('핵심 키워드를 적어 주세요.')
  if (!isDate(input.date)) throw new Error('날짜를 골라 주세요.')
  return { kind: toPostKind(input.kind), title, date: input.date, eventId: input.eventId || null, body: input.body.slice(0, BODY_MAX) }
}

export function cleanProfile(body: string): string {
  return body.slice(0, BODY_MAX)
}

/** 매뉴얼이 비어 있을 때 넣어 주는 목차 */
export const MANUAL_TEMPLATE = [
  '## 스터디가 하는 일',
  '',
  '',
  '## 모이는 때와 곳',
  '',
  '',
  '## 한 회 진행 순서',
  '1. ',
  '',
  '## 역할',
  '- 발제: ',
  '- 기록: ',
  '',
  '## 피드백 주는 법',
  '- ',
  '',
  '## 이 지도 쓰는 법',
  '- 훈련이 끝나면 훈련 일지를 써요.',
  '- 받은 피드백은 피드백 보관함에 남겨요.',
  '- 같이 이야기할 거리는 이야기거리 판에 올려요.',
].join('\n')

/** 한 줄 답글 길이 */
export const REPLY_MAX = 200
/** 스터디 이름 길이 */
export const NAME_MAX = 20

export function cleanReply(body: string): string {
  const v = body.replace(/\s+/g, ' ').trim().slice(0, REPLY_MAX)
  if (!v) throw new Error('답글을 적어 주세요.')
  return v
}

export function cleanName(name: string): string {
  const v = name.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX)
  if (!v) throw new Error('이름을 적어 주세요.')
  return v
}
