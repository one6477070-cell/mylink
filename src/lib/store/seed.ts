import { keywordId, keywordKey, linkId, orderPair } from '../keyword'
import { RELATIONS } from '../relations'
import { addDays, dateKey, journalId } from '../dates'
import type { CalEvent, Feedback, Fragment, Journal, Link, Manual, Person, Post, Profile, Relation, Reply, Revision, TrashItem } from '../types'

/** 체험 모드에서 '나' */
export const DEMO_USER: Person = { uid: 'demo-me', name: '나' }

const HANEUL: Person = { uid: 'demo-haneul', name: '하늘' }
const DOYUN: Person = { uid: 'demo-doyun', name: '도윤' }
const SEOA: Person = { uid: 'demo-seoa', name: '서아' }

export type DemoState = {
  fragments: Record<string, Fragment>
  links: Record<string, Link>
  events: Record<string, CalEvent>
  journals: Record<string, Journal>
  feedback: Record<string, Feedback>
  posts: Record<string, Post>
  profiles: Record<string, Profile>
  manual: Manual | null
  /** 수정 이력: 'note:id' 또는 'manual' → 새것부터 */
  revisions: Record<string, Revision[]>
  trash: Record<string, TrashItem>
  replies: Record<string, Reply>
  /** 체험 모드에서 내가 정한 이름 (없으면 '나') */
  myName: string | null
}

/**
 * 체험용 예시: 연기론 스터디.
 * 개념 노트 본문과 관계 종류를 한 번에 볼 수 있게 짰다.
 * 포함 → 구조 보기의 위계 나무, 다음 단계·발전·영향 → 흐름(순서)으로 그려진다.
 */
export function createSeed(now = Date.now()): DemoState {
  const hour = 60 * 60 * 1000
  const fragments: Record<string, Fragment> = {}
  const links: Record<string, Link> = {}

  const note = (text: string, by: Person, hoursAgo: number, body = '', alsoBy: Person[] = []) => {
    const id = keywordId(text)
    const at = now - hoursAgo * hour
    fragments[id] = {
      id,
      kind: 'keyword',
      text,
      key: keywordKey(text),
      createdBy: by,
      createdAt: at,
      updatedAt: at,
      throwers: Object.fromEntries([by, ...alsoBy].map((p) => [p.uid, p.name])),
      body,
      updatedBy: null,
      aliases: [],
    }
    return id
  }
  const memo = (id: string, text: string, by: Person, hoursAgo: number) => {
    const at = now - hoursAgo * hour
    fragments[id] = {
      id,
      kind: 'thought',
      text,
      key: null,
      createdBy: by,
      createdAt: at,
      updatedAt: at,
      throwers: { [by.uid]: by.name },
      body: '',
      updatedBy: null,
      aliases: [],
    }
    return id
  }
  /** 방향이 있는 관계는 from → to */
  const relate = (from: string, to: string, rel: Relation, by: Person, hoursAgo: number) => {
    const id = linkId(from, to, by.uid)
    const [a, b] = orderPair(from, to)
    links[id] = {
      id,
      a,
      b,
      createdBy: by,
      createdAt: now - hoursAgo * hour,
      rel,
      from: RELATIONS[rel].directed ? from : null,
    }
  }

  const system = note(
    '스타니슬랍스키 시스템',
    HANEUL,
    96,
    '배우가 무대에서 "진짜로 사는" 상태에 이르기 위한 훈련 체계.\n초기에는 [[정서 기억]]처럼 내면에서 출발했고, 후기에는 [[신체적 행동법]]으로 몸의 행동에서 출발하는 쪽으로 옮겨 갔다.\n바탕 개념: [[주어진 상황]], [[마법의 만약]], [[초목표]]',
  )
  const given = note('주어진 상황', HANEUL, 95, '희곡이 정해 둔 사실 전부: 때, 곳, 사건, 인물 관계. [[마법의 만약]]은 이 안에서 작동한다.')
  const magicIf = note('마법의 만약', HANEUL, 94, '"내가 이 [[주어진 상황]]에 놓인다면 무엇을 할까?" 상상을 행동으로 바꾸는 질문.')
  const superObj = note('초목표', DOYUN, 90, '작품 전체를 꿰뚫는 인물의 가장 큰 바람. 장면마다의 목표가 여기로 모인다.')
  const emotion = note(
    '정서 기억',
    DOYUN,
    88,
    '배우 자신의 과거 경험을 떠올려 감정을 되살리는 방법. 스타니슬랍스키는 나중에 비중을 줄였지만 [[메소드 연기]]의 중심이 되었다.',
  )
  const physical = note('신체적 행동법', HANEUL, 86, '감정을 직접 짜내지 않고, 단순하고 구체적인 신체 행동을 따라가면 감정이 뒤따른다는 후기 방법.')
  const method = note('메소드 연기', DOYUN, 80, '리 스트라스버그가 액터스 스튜디오에서 정리한 미국식 갈래. [[정서 기억]]을 크게 키웠다.')
  const adler = note('스텔라 애들러', SEOA, 78, '배우의 기억보다 상상력과 [[주어진 상황]]을 강조했다. 스트라스버그의 [[정서 기억]] 중심 수업과 갈라섰다.')
  const meisner = note('마이스너 테크닉', SEOA, 76, '"상상의 상황 속에서 진실하게 사는 것". 상대에게서 출발한다. 대표 훈련은 [[반복 연습]].', [DEMO_USER])
  const repetition = note('반복 연습', SEOA, 75, '두 사람이 상대에게서 본 것을 그대로 주고받으며, 머리가 아니라 반응으로 연기하게 만드는 훈련.')
  const independent = note('독립적 행동', SEOA, 74, '혼자서도 집중이 깨지지 않는 어려운 일을 하면서 [[반복 연습]]을 이어 가는 단계.')
  const prep = note('감정 준비', SEOA, 73, '장면에 들어가기 전, 상상으로 감정을 채우고 들어가는 준비.')
  const scene = note('장면 작업', SEOA, 72, '앞에서 익힌 반응을 대본 위에 올리는 마지막 단계.')
  const chekhov = note('미하일 체호프', DOYUN, 70, '스타니슬랍스키의 제자. 상상과 몸의 결합, [[심리적 제스처]]로 자기 길을 냈다.')
  const gesture = note('심리적 제스처', DOYUN, 69)
  const brecht = note('브레히트', SEOA, 60, '관객이 인물에 빠져들지 않고 거리를 두고 판단하게 하는 연극. [[낯설게 하기]]')
  const alienation = note('낯설게 하기', SEOA, 59)
  const grotowski = note('그로토프스키', HANEUL, 50, '가난한 연극. 배우의 몸과 관객의 만남 말고는 모두 덜어 낸다.')
  note('관통행동', DEMO_USER, 3)

  const m1 = memo('t:seed-adler', '애들러가 1934년 파리에서 스타니슬랍스키를 직접 만나고 돌아와서 [[메소드 연기]]와 갈라졌다는데, 다음 시간에 자료 찾아보기', SEOA, 40)
  const m2 = memo('t:seed-scene', '장면 연습 때 [[신체적 행동법]]과 [[반복 연습]]을 같이 쓰면 어떨까?', HANEUL, 20)

  relate(system, given, 'includes', HANEUL, 95)
  relate(system, magicIf, 'includes', HANEUL, 94)
  relate(system, superObj, 'includes', DOYUN, 90)
  relate(system, emotion, 'includes', DOYUN, 88)
  relate(system, physical, 'includes', HANEUL, 86)
  relate(emotion, physical, 'develops', HANEUL, 85)
  relate(system, method, 'influences', DOYUN, 80)
  relate(emotion, method, 'develops', DOYUN, 79)
  relate(system, adler, 'influences', SEOA, 78)
  relate(adler, method, 'opposes', SEOA, 77)
  relate(system, meisner, 'influences', SEOA, 76)
  relate(meisner, repetition, 'includes', SEOA, 75)
  relate(meisner, independent, 'includes', SEOA, 74)
  relate(meisner, prep, 'includes', SEOA, 73)
  relate(meisner, scene, 'includes', SEOA, 72)
  relate(repetition, independent, 'next', SEOA, 71)
  relate(independent, prep, 'next', SEOA, 71)
  relate(prep, scene, 'next', SEOA, 71)
  relate(given, magicIf, 'next', HANEUL, 93)
  relate(system, chekhov, 'develops', DOYUN, 70)
  relate(chekhov, gesture, 'includes', DOYUN, 69)
  relate(system, brecht, 'opposes', SEOA, 60)
  relate(brecht, alienation, 'includes', SEOA, 59)
  relate(physical, grotowski, 'influences', HANEUL, 50)
  relate(magicIf, adler, 'similar', SEOA, 45)
  relate(m1, adler, 'related', SEOA, 40)
  relate(m1, method, 'related', SEOA, 40)
  relate(m2, physical, 'related', HANEUL, 20)
  relate(m2, repetition, 'related', HANEUL, 20)


  // 공유 캘린더와 훈련 일지: 오늘을 기준으로
  const today = dateKey(new Date(now))
  const events: Record<string, CalEvent> = {}
  const journals: Record<string, Journal> = {}
  const event = (id: string, offset: number, start: string | null, end: string | null, title: string, place: string, by: Person) => {
    events[id] = { id, date: addDays(today, offset), start, end, title, place, memo: '', createdBy: by, createdAt: now - 50 * hour }
  }
  const journal = (offset: number, by: Person, body: string) => {
    const date = addDays(today, offset)
    const id = journalId(date, by.uid)
    const at = now - (-offset * 24 + 2) * hour
    journals[id] = { id, date, body, createdBy: by, createdAt: at, updatedAt: at }
  }
  event('e:seed-study', 0, '19:00', '21:00', '연기론 스터디 3회: 마이스너', '연습실 B', HANEUL)
  event('e:seed-class', -1, '14:30', '17:20', '연기 수업: 장면 발표', '201호', SEOA)
  event('e:seed-workshop', 2, '20:00', '23:00', '워크숍 연습', '소극장', DOYUN)
  event('e:seed-reading', 7, null, null, '다음 발제: 미하일 체호프', '', DOYUN)
  journal(-1, SEOA, [
    '## 오늘의 훈련',
    '- 장면 발표 전에 [[반복 연습]] 10분',
    '- 상대 대사를 듣기 전에 반응을 정해 두는 버릇이 또 나왔다',
    '',
    '## 포착: 아이디어 / 피드백 / 직관',
    '> 교수님: 듣는 척이 아니라 정말 들어야 다음 말이 나온다',
    '',
    '## 연결한 개념',
    '[[마이스너 테크닉]] #장면연습',
  ].join('\n'))
  journal(-1, HANEUL, [
    '## 오늘의 훈련',
    '- [[신체적 행동법]]으로 독백 동선만 먼저 정리',
    '- 감정을 먼저 만들지 않으니 오히려 덜 막혔다',
    '',
    '## 연결한 개념',
    '[[스타니슬랍스키 시스템]] #독백',
  ].join('\n'))

  // 피드백 보관함 예시: 어제 장면 발표에서 서아가 받은 피드백
  const feedback: Record<string, Feedback> = {}
  const fb = (id: string, offset: number, to: Person, by: Person, eventId: string | null, body: string) => {
    const at = now - (-offset * 24 + 1) * hour
    feedback[id] = { id, date: addDays(today, offset), to, eventId, body, createdBy: by, createdAt: at, updatedAt: at }
  }
  fb('f:seed-1', -1, SEOA, HANEUL, 'e:seed-class', '대사를 듣기 전에 표정이 먼저 움직였어요. [[반복 연습]]처럼 상대 말이 끝날 때까지 기다려 보면 좋겠어요.')
  fb('f:seed-2', -1, SEOA, DEMO_USER, 'e:seed-class', '두 번째 비트에서 시선이 상대에게 붙어 있어서 장면이 살았어요.')
  fb('f:seed-3', -1, HANEUL, SEOA, null, '[[신체적 행동법]]으로 동선을 먼저 잡으니 독백이 덜 흔들렸어요. 다음엔 숨 쉬는 자리도 정해 보면 좋겠어요.')

  // 이야기거리 판 예시
  const posts: Record<string, Post> = {}
  const post = (id: string, offset: number, kind: Post['kind'], title: string, by: Person, eventId: string | null, body: string) => {
    const at = now - (-offset * 24 + 3) * hour
    posts[id] = { id, kind, title, date: addDays(today, offset), eventId, body, noteId: null, createdBy: by, createdAt: at, updatedAt: at }
  }
  post('p:seed-1', -1, 'question', '듣는 척과 정말 듣기', SEOA, 'e:seed-class', '장면 발표 때 "듣는 척이 아니라 정말 들어야 한다"는 말을 들었는데, 몸으로는 무엇이 다른 걸까요? [[반복 연습]]과 이어질 것 같아요.')
  post('p:seed-2', -2, 'issue', '워크숍 동선 정하는 순서', DOYUN, 'e:seed-workshop', '동선을 연출이 먼저 정할지, 배우가 [[신체적 행동법]]으로 먼저 찾아볼지 맞춰 보고 싶어요.')
  post('p:seed-3', -7, 'presentation', '상대에게서 출발하기', HANEUL, null, [
    '## 요약',
    '[[마이스너 테크닉]]은 내 감정이 아니라 상대의 행동에서 연기를 시작한다.',
    '',
    '## 같이 이야기할 것',
    '- [[신체적 행동법]]과는 어디서 만나고 어디서 갈라질까?',
  ].join('\n'))

  // 배우 페이지 예시
  const profiles: Record<string, Profile> = {
    [SEOA.uid]: {
      uid: SEOA.uid,
      name: SEOA.name,
      body: ['듣고 반응하는 배우가 되고 싶어요.', '', '## 요즘 붙잡고 있는 것', '- 상대 말을 끝까지 듣기', '', '## 해 온 작업', '- 장면 발표 「갈매기」 니나'].join('\n'),
      updatedAt: now - 30 * hour,
    },
  }

  const manual: Manual = {
    body: [
      '## 한 회 진행 순서',
      '1. 몸 풀기 20분',
      '2. 발제 30분, 토론 30분',
      '3. 장면 훈련과 피드백',
      '',
      '## 피드백 주는 법',
      '- 본 것을 먼저, 해석은 나중에',
      '- 받은 피드백은 피드백 보관함에 남겨요',
    ].join('\n'),
    updatedBy: HANEUL,
    updatedAt: now - 48 * hour,
    locked: false,
  }

  const replies: Record<string, Reply> = {
    'y:seed-1': { id: 'y:seed-1', target: 'post', targetId: 'p:seed-1', body: '저도 같은 데서 걸렸어요. 다음 시간에 같이 해 봐요.', createdBy: DOYUN, createdAt: now - 20 * hour },
    'y:seed-2': { id: 'y:seed-2', target: 'feedback', targetId: 'f:seed-3', body: '고마워요. 숨 자리부터 표시해 볼게요.', createdBy: HANEUL, createdAt: now - 18 * hour },
  }

  return { fragments, links, events, journals, feedback, posts, profiles, manual, revisions: {}, trash: {}, replies, myName: null }
}
