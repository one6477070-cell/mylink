import { BODY_MAX } from './keyword'
import type { FeedbackInput, PostInput, PostKind, ProfileInput } from './types'

/** 발제·담론 종류의 화면 이름 */
export const POST_KINDS: Record<PostKind, { label: string; hint: string }> = {
  presentation: { label: '발제', hint: '스터디에서 맡아 발표한 글' },
  source: { label: '자료', hint: '책·기사·영상 같은 읽을거리' },
  discussion: { label: '토론', hint: '토론에서 나온 이야기와 질문' },
}

export const POST_KIND_LIST: PostKind[] = ['presentation', 'source', 'discussion']

export function toPostKind(v: unknown): PostKind {
  return v === 'source' || v === 'discussion' ? v : 'presentation'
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

/** 발제·담론 입력값 정리 */
export function cleanPost(input: PostInput): PostInput {
  const title = input.title.trim().slice(0, 80)
  if (!title) throw new Error('제목을 적어 주세요.')
  if (!isDate(input.date)) throw new Error('날짜를 골라 주세요.')
  const url = input.url.trim().slice(0, 500)
  if (url && !/^https?:\/\//i.test(url)) throw new Error('출처 링크는 http:// 또는 https:// 로 시작해야 해요.')
  return { kind: toPostKind(input.kind), title, date: input.date, url, body: input.body.slice(0, BODY_MAX) }
}

export function cleanProfile(input: ProfileInput): ProfileInput {
  return { headline: input.headline.trim().slice(0, 80), body: input.body.slice(0, BODY_MAX) }
}

/** 배우 페이지를 처음 쓸 때 넣어 주는 틀 */
export const PROFILE_TEMPLATE = [
  '## 지금 붙잡고 있는 과제',
  '- ',
  '',
  '## 나의 강점',
  '- ',
  '',
  '## 넘어야 할 것',
  '- ',
  '',
  '## 해 온 작업',
  '- ',
].join('\n')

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
  '- 발제와 읽을거리는 발제·담론 모음에 올려요.',
].join('\n')
