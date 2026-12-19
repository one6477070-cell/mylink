import { createRemoteJWKSet, jwtVerify } from 'jose'
import { gcalConfig, mirror, type SourceEvent } from '@/lib/gcal'

/*
 * 구글 캘린더로 바로 복사 (src/lib/gcal.ts).
 * 일정을 더하거나 고치거나 지운 브라우저가 부른다.
 * 1) 부른 사람의 Firebase 로그인 토큰을 확인한다.
 * 2) 그 토큰으로 Firestore의 일정 전체를 읽는다. 보안 규칙이 그대로 걸려서 멤버만 읽힌다.
 * 3) 구글 캘린더를 그 목록과 똑같이 맞춘다. 비밀 값은 Vercel 환경 변수에만 둔다.
 */

export const maxDuration = 60

const PROJECT = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? ''
const JWKS = createRemoteJWKSet(new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'))

type FsValue = { stringValue?: string; nullValue?: null }
type FsDoc = { name: string; fields?: Record<string, FsValue> }

const str = (v: FsValue | undefined) => v?.stringValue ?? ''
const opt = (v: FsValue | undefined) => (v?.stringValue ? v.stringValue : null)

/** 서울 날짜 'YYYY-MM-DD' */
const seoulToday = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10)

export async function POST(request: Request) {
  if (!PROJECT || !gcalConfig()) return Response.json({ error: '구글 캘린더 설정이 아직 없어요' }, { status: 503 })

  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? ''
  try {
    await jwtVerify(token, JWKS, { issuer: `https://securetoken.google.com/${PROJECT}`, audience: PROJECT })
  } catch {
    return Response.json({ error: '로그인이 필요해요' }, { status: 401 })
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  const space = typeof body?.space === 'string' ? body.space : ''
  if (!/^[A-Za-z0-9_-]{1,40}$/.test(space)) return Response.json({ error: '잘못된 요청이에요' }, { status: 400 })

  // 부른 사람의 토큰으로 읽는다: 멤버가 아니면 보안 규칙이 막는다
  const events: SourceEvent[] = []
  let page = ''
  do {
    const url = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/spaces/${space}/events?pageSize=300${page ? `&pageToken=${encodeURIComponent(page)}` : ''}`
    const res = await fetch(url, { headers: { authorization: `Bearer ${token}` }, cache: 'no-store' })
    if (!res.ok) return Response.json({ error: '스터디원만 할 수 있어요' }, { status: 403 })
    const j = (await res.json()) as { documents?: FsDoc[]; nextPageToken?: string }
    for (const d of j.documents ?? []) {
      const f = d.fields ?? {}
      events.push({
        id: d.name.split('/').pop() as string,
        date: str(f.date),
        start: opt(f.start),
        end: opt(f.end),
        title: str(f.title),
        place: str(f.place),
        memo: str(f.memo),
      })
    }
    page = j.nextPageToken ?? ''
  } while (page)

  try {
    const result = await mirror({ space, events, today: seoulToday(), site: new URL('/map', request.url).toString() })
    return Response.json(result)
  } catch (e) {
    console.error('[gcal]', e)
    return Response.json({ error: '구글 캘린더에 옮기지 못했어요' }, { status: 502 })
  }
}
