/*
 * 휴대폰·컴퓨터 푸시 알림 (사용자 요청, 2026-12-13).
 * 기기마다 '알림 받기'를 켜면 그 기기의 구독이 spaces/{id}/push/{기기 id}에 남는다.
 * 무엇을 받을지(종류)도 기기마다 고른다. 보내기는 /api/push가 한다 (VAPID 비밀 키는 Vercel 환경 변수에만).
 * 서버 없이 쓰는 무료 요금제라, 알림은 일을 한 사람의 브라우저가 저장에 성공한 뒤 /api/push에 부탁해서 나간다.
 */

export type PushKind = 'manual' | 'calendar' | 'feedback' | 'journal' | 'board' | 'notes'

export const PUSH_KINDS: { id: PushKind; label: string; hint: string; default: boolean }[] = [
  { id: 'manual', label: '매뉴얼이 바뀌면', hint: '누가 어디를 고쳤는지', default: true },
  { id: 'calendar', label: '새 일정', hint: '날짜와 일정 이름', default: true },
  { id: 'feedback', label: '나에게 온 피드백', hint: '나에게 쓴 것과 주고받은 피드백의 댓글', default: true },
  { id: 'journal', label: '일지 쓰기 알림', hint: '스터디가 있는 날 밤 9시 30분쯤, 그날 일지를 아직 안 썼으면', default: true },
  { id: 'board', label: '새 이야기거리', hint: '질문·소통 지점·발제 카드', default: false },
  { id: 'notes', label: '새 개념 노트', hint: '지도에 새 개념이 생기면', default: false },
]

/** '일지 쓰기 알림'이 생기기 전에 켠 기기는 고른 적이 없으니 켬으로 본다 (서버 /api/cron/journal 도 같은 규칙) */
export const JOURNAL_KIND_SINCE = Date.parse('2026-12-20T06:00:00Z')

export const DEFAULT_PUSH_KINDS: PushKind[] = PUSH_KINDS.filter((k) => k.default).map((k) => k.id)

/** 보낼 알림 하나 */
export type PushMessage = {
  kind: PushKind
  title: string
  body: string
  /** 이 사람에게만 (피드백) */
  to?: string
  /** 시험 알림: 보낸 사람 자신의 기기에만 */
  test?: boolean
}

/** 이 기기의 구독 */
export type PushDevice = {
  id: string
  endpoint: string
  p256dh: string
  auth: string
  kinds: PushKind[]
  /** 어떤 기기인지 알아보게 ('아이폰', '맥' 등) */
  device: string
}

export const PUSH_TITLE_MAX = 60
export const PUSH_BODY_MAX = 140

export const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s)

/** 구독 주소로 만드는 기기 id (같은 기기에서 다시 켜도 같은 문서를 쓴다) */
export async function deviceId(uid: string, endpoint: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint))
  const hex = [...new Uint8Array(buf)].slice(0, 10).map((b) => b.toString(16).padStart(2, '0')).join('')
  return `${uid}_${hex}`
}

export function deviceName(ua: string): string {
  if (/iPhone/.test(ua)) return '아이폰'
  if (/iPad/.test(ua)) return '아이패드'
  if (/Android/.test(ua)) return '안드로이드'
  if (/Mac OS X/.test(ua)) return '맥'
  if (/Windows/.test(ua)) return '윈도우'
  return '이 기기'
}
