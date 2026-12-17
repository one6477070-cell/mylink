import { createRemoteJWKSet, jwtVerify } from 'jose'
import { sendNotification, setVapidDetails } from 'web-push'
import { PUSH_BODY_MAX, PUSH_KINDS, PUSH_TITLE_MAX, clip, type PushKind } from '@/lib/push'

/*
 * 푸시 알림 보내기 (src/lib/push.ts).
 * 1) 보낸 사람의 Firebase 로그인 토큰을 확인한다 (구글 공개 키로).
 * 2) 그 토큰으로 Firestore에서 구독 목록을 읽는다. 보안 규칙이 그대로 걸려서 멤버만 읽힌다.
 * 3) 보낸 사람을 빼고, 그 종류를 켜 둔 기기에만 보낸다.
 * 비밀 키(VAPID_PRIVATE_KEY)는 Vercel 환경 변수에만 둔다. 코드와 GitHub에는 넣지 않는다.
 */

const PROJECT = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? ''
const JWKS = createRemoteJWKSet(new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'))
const KINDS = new Set<string>(PUSH_KINDS.map((k) => k.id))

type FsValue = { stringValue?: string; arrayValue?: { values?: FsValue[] } }
type FsDoc = { name: string; fields?: Record<string, FsValue> }

const str = (v: FsValue | undefined) => v?.stringValue ?? ''

export async function POST(request: Request) {
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
  const priv = process.env.VAPID_PRIVATE_KEY
  if (!pub || !priv || !PROJECT) return Response.json({ error: '알림 설정이 아직 없어요' }, { status: 503 })

  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? ''
  let sender: string
  try {
    const { payload } = await jwtVerify(token, JWKS, { issuer: `https://securetoken.google.com/${PROJECT}`, audience: PROJECT })
    if (!payload.sub) throw new Error('no sub')
    sender = payload.sub
  } catch {
    return Response.json({ error: '로그인이 필요해요' }, { status: 401 })
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  const space = typeof body?.space === 'string' ? body.space : ''
  const kind = typeof body?.kind === 'string' ? body.kind : ''
  if (!/^[A-Za-z0-9_-]{1,40}$/.test(space) || !KINDS.has(kind)) return Response.json({ error: '잘못된 요청이에요' }, { status: 400 })
  const to = typeof body?.to === 'string' ? body.to : null
  // 시험 알림은 보낸 사람 자신의 기기에만, 종류와 상관없이
  const test = body?.test === true
  const title = clip(String(body?.title ?? '').trim(), PUSH_TITLE_MAX)
  const text = clip(String(body?.body ?? '').trim(), PUSH_BODY_MAX)
  if (!title) return Response.json({ error: '제목이 없어요' }, { status: 400 })

  // 보낸 사람의 토큰으로 읽는다: 멤버가 아니면 보안 규칙이 막는다
  const url = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/spaces/${space}/push?pageSize=300`
  const res = await fetch(url, { headers: { authorization: `Bearer ${token}` }, cache: 'no-store' })
  if (!res.ok) return Response.json({ error: '스터디원만 보낼 수 있어요' }, { status: 403 })
  const docs = ((await res.json()) as { documents?: FsDoc[] }).documents ?? []

  setVapidDetails(process.env.VAPID_SUBJECT || 'https://mylink.vercel.app', pub, priv)
  const message = JSON.stringify({ title, body: text, url: '/map', tag: kind })
  const targets = docs.filter((d) => {
    const f = d.fields ?? {}
    const uid = str(f.uid)
    const kinds = (f.kinds?.arrayValue?.values ?? []).map(str) as PushKind[]
    if (!uid || !str(f.endpoint).startsWith('https://')) return false
    if (test) return uid === sender
    return uid !== sender && (!to || uid === to) && kinds.includes(kind as PushKind)
  })
  const results = await Promise.allSettled(
    targets.map((d) => {
      const f = d.fields ?? {}
      return sendNotification({ endpoint: str(f.endpoint), keys: { p256dh: str(f.p256dh), auth: str(f.auth) } }, message, { TTL: 60 * 60 * 24 })
    }),
  )
  const sent = results.filter((r) => r.status === 'fulfilled').length
  return Response.json({ sent, failed: results.length - sent })
}
