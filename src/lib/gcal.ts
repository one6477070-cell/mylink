import { SignJWT, importPKCS8 } from 'jose'

/*
 * 구글 캘린더로 바로 복사 (서버 전용, /api/gcal에서만 부른다).
 * 마이링크 일정이 원본이고, 구글 캘린더 한 개를 그 거울로 둔다. 한쪽 방향이라 구글에서 고친 건 다음 복사 때 되돌아간다.
 * 구글 서비스 계정(로봇 계정)이 그 캘린더에 '일정 변경' 권한으로 공유되어 있어야 한다.
 * 비밀 값은 Vercel 환경 변수에만 둔다: GOOGLE_SERVICE_ACCOUNT_JSON(키 파일 내용 통째로), GOOGLE_CALENDAR_ID
 */

export type SourceEvent = { id: string; date: string; start: string | null; end: string | null; title: string; place: string; memo: string }

type GEvent = {
  id: string
  status?: string
  extendedProperties?: { private?: Record<string, string> }
}

const API = 'https://www.googleapis.com/calendar/v3'
const TZ = 'Asia/Seoul'

/** 지난 며칠 전 일정부터 거울에 둘지 (구독 주소와 같은 3달) */
export const MIRROR_PAST_DAYS = 92

export function gcalConfig(): { email: string; key: string; calendarId: string } | null {
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_JSON
  const calendarId = process.env.GOOGLE_CALENDAR_ID?.trim()
  if (!raw || !calendarId) return null
  try {
    const j = JSON.parse(raw) as { client_email?: string; private_key?: string }
    if (!j.client_email || !j.private_key) return null
    return { email: j.client_email, key: j.private_key, calendarId }
  } catch {
    return null
  }
}

let cached: { token: string; until: number } | null = null

/** 서비스 계정 키로 구글 접근 토큰을 받는다 (한 시간짜리, 서버 안에서 재사용) */
async function accessToken(email: string, pem: string): Promise<string> {
  if (cached && cached.until > Date.now() + 60_000) return cached.token
  const key = await importPKCS8(pem, 'RS256')
  const now = Math.floor(Date.now() / 1000)
  const assertion = await new SignJWT({ scope: 'https://www.googleapis.com/auth/calendar.events' })
    .setProtectedHeader({ alg: 'RS256', typ: 'JWT' })
    .setIssuer(email)
    .setAudience('https://oauth2.googleapis.com/token')
    .setIssuedAt(now)
    .setExpirationTime(now + 3600)
    .sign(key)
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
    cache: 'no-store',
  })
  if (!res.ok) throw new Error(`구글 로그인 실패 (${res.status})`)
  const j = (await res.json()) as { access_token: string; expires_in: number }
  cached = { token: j.access_token, until: Date.now() + j.expires_in * 1000 }
  return j.access_token
}

/** 구글 일정 id: 마이링크 일정 id를 16진수로 (구글은 소문자 a–v와 숫자만 받는다). 늘 같은 id라 두 번 만들어지지 않는다 */
export function googleId(id: string): string {
  return 'ml' + Array.from(new TextEncoder().encode(id), (b) => b.toString(16).padStart(2, '0')).join('')
}

export function shiftDate(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/** 끝 시각이 없거나 시작보다 앞이면 한 시간짜리로 */
function endOf(e: SourceEvent): { date: string; time: string } {
  const start = e.start as string
  if (e.end && e.end > start) return { date: e.date, time: e.end }
  const [h, m] = start.split(':').map(Number)
  const mm = String(m).padStart(2, '0')
  if (h + 1 >= 24) return { date: shiftDate(e.date, 1), time: `00:${mm}` }
  return { date: e.date, time: `${String(h + 1).padStart(2, '0')}:${mm}` }
}

/** [[링크]]는 글자만 남긴다 */
const plain = (memo: string) => memo.replace(/\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]+))?\]\]/g, (_m, a: string, b?: string) => b ?? a)

/** 짧은 지문: 내용이 같으면 구글 쪽을 다시 고치지 않는다 */
function hash(s: string): string {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return (h >>> 0).toString(36)
}

function toGoogle(e: SourceEvent, space: string, site: string) {
  const timed = !!e.start && /^\d{2}:\d{2}$/.test(e.start)
  const end = timed ? endOf(e) : null
  const memo = plain(e.memo ?? '').trim()
  const body = {
    summary: e.title,
    location: e.place || undefined,
    description: [memo, `스터디 지도에서 보기: ${site}`].filter(Boolean).join('\n\n'),
    start: timed ? { dateTime: `${e.date}T${e.start}:00`, timeZone: TZ } : { date: e.date },
    end: end ? { dateTime: `${end.date}T${end.time}:00`, timeZone: TZ } : { date: shiftDate(e.date, 1) },
  }
  const sum = hash(JSON.stringify(body))
  return { ...body, id: googleId(e.id), status: 'confirmed', extendedProperties: { private: { mylink: space, mylinkId: e.id, mylinkHash: sum } } }
}

/**
 * 마이링크 일정 목록(원본)과 구글 캘린더를 맞춘다: 없으면 만들고, 다르면 고치고, 원본에서 사라졌으면 지운다.
 * 마이링크가 만든 구글 일정(mylink 표시가 있는 것)만 건드린다. 사람이 구글에서 직접 넣은 일정은 그대로 둔다
 */
export async function mirror(opts: { space: string; events: SourceEvent[]; today: string; site: string }) {
  const cfg = gcalConfig()
  if (!cfg) throw new Error('not-configured')
  const token = await accessToken(cfg.email, cfg.key)
  const cal = `${API}/calendars/${encodeURIComponent(cfg.calendarId)}/events`
  const headers = { authorization: `Bearer ${token}`, 'content-type': 'application/json' }
  const from = shiftDate(opts.today, -MIRROR_PAST_DAYS)

  // 1) 구글 쪽에 이미 있는 마이링크 일정
  const have = new Map<string, GEvent>()
  let page: string | undefined
  do {
    const q = new URLSearchParams({ privateExtendedProperty: `mylink=${opts.space}`, maxResults: '2500', timeMin: `${from}T00:00:00+09:00` })
    if (page) q.set('pageToken', page)
    const res = await fetch(`${cal}?${q}`, { headers, cache: 'no-store' })
    if (!res.ok) throw new Error(`구글 캘린더 읽기 실패 (${res.status}) ${await res.text()}`)
    const j = (await res.json()) as { items?: GEvent[]; nextPageToken?: string }
    for (const g of j.items ?? []) have.set(g.id, g)
    page = j.nextPageToken
  } while (page)

  // 2) 만들기·고치기
  const want = opts.events.filter((e) => e.date >= from && /^\d{4}-\d{2}-\d{2}$/.test(e.date) && e.title).map((e) => toGoogle(e, opts.space, opts.site))
  const keep = new Set(want.map((w) => w.id))
  let created = 0
  let updated = 0
  let removed = 0
  for (const w of want) {
    const g = have.get(w.id)
    if (g && g.status !== 'cancelled' && g.extendedProperties?.private?.mylinkHash === w.extendedProperties.private.mylinkHash) continue
    if (!g) {
      const res = await fetch(cal, { method: 'POST', headers, body: JSON.stringify(w) })
      if (res.ok) {
        created++
        continue
      }
      // 409: 예전에 지운 같은 id가 남아 있다 → 아래에서 고쳐서 되살린다
      if (res.status !== 409) throw new Error(`구글 일정 만들기 실패 (${res.status}) ${await res.text()}`)
    }
    const res = await fetch(`${cal}/${w.id}`, { method: 'PUT', headers, body: JSON.stringify(w) })
    if (!res.ok) throw new Error(`구글 일정 고치기 실패 (${res.status}) ${await res.text()}`)
    updated++
  }

  // 3) 원본에서 사라진 것 지우기
  for (const [id, g] of have) {
    if (keep.has(id) || g.status === 'cancelled') continue
    const res = await fetch(`${cal}/${id}`, { method: 'DELETE', headers })
    if (!res.ok && res.status !== 404 && res.status !== 410) throw new Error(`구글 일정 지우기 실패 (${res.status})`)
    removed++
  }
  return { created, updated, removed, total: want.length }
}
