import { SignJWT, importPKCS8 } from 'jose'
import { sendNotification, setVapidDetails } from 'web-push'
import { JOURNAL_KIND_SINCE } from '@/lib/push'

/*
 * 일지 쓰기 알림 (사용자 결정 2026-12-20: 자동만).
 * Vercel 예약(vercel.json crons)이 매일 밤 한 번 부른다. 무료 요금제라 정한 시각에서 최대 1시간 늦을 수 있다.
 * 오늘(서울) 시간이 정해진 일정이 있는 날만, 오늘 일지를 아직 안 쓴(본문이 빈) 사람의 기기 중
 * 화면 설정 → 알림에서 '일지 쓰기 알림'을 켠 기기에만 보낸다.
 * 읽기는 읽기 전용 서비스 계정(FIREBASE_READER_KEY, Cloud Datastore 뷰어)으로 한다.
 * 비밀 값(FIREBASE_READER_KEY, CRON_SECRET, VAPID_PRIVATE_KEY)은 Vercel 환경 변수에만 둔다.
 */

type FsValue = { stringValue?: string; timestampValue?: string; arrayValue?: { values?: FsValue[] } }
type FsDoc = { name: string; fields?: Record<string, FsValue> }
const str = (v: FsValue | undefined) => v?.stringValue ?? ''

async function readerToken(key: { client_email: string; private_key: string; token_uri?: string }) {
  const uri = key.token_uri ?? 'https://oauth2.googleapis.com/token'
  const jwt = await new SignJWT({ scope: 'https://www.googleapis.com/auth/datastore' })
    .setProtectedHeader({ alg: 'RS256', typ: 'JWT' })
    .setIssuer(key.client_email)
    .setAudience(uri)
    .setIssuedAt()
    .setExpirationTime('10m')
    .sign(await importPKCS8(key.private_key, 'RS256'))
  const r = await fetch(uri, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: jwt }),
    cache: 'no-store',
  })
  if (!r.ok) throw new Error(`token ${r.status}`)
  return ((await r.json()) as { access_token: string }).access_token
}

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
  const priv = process.env.VAPID_PRIVATE_KEY
  const rawKey = process.env.FIREBASE_READER_KEY
  const project = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID
  const space = process.env.NEXT_PUBLIC_SPACE_ID || 'main'
  if (!pub || !priv || !rawKey || !project) return Response.json({ error: '설정이 아직 없어요' }, { status: 503 })

  const today = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10)
  const token = await readerToken(JSON.parse(rawKey))
  const base = `https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents/spaces/${space}`
  const list = async (col: string) => {
    const out: FsDoc[] = []
    let page = ''
    do {
      const r = await fetch(`${base}/${col}?pageSize=300${page ? `&pageToken=${encodeURIComponent(page)}` : ''}`, { headers: { authorization: `Bearer ${token}` }, cache: 'no-store' })
      if (!r.ok) throw new Error(`${col} ${r.status}`)
      const j = (await r.json()) as { documents?: FsDoc[]; nextPageToken?: string }
      out.push(...(j.documents ?? []))
      page = j.nextPageToken ?? ''
    } while (page)
    return out
  }

  const events = await list('events')
  const todays = events.filter((d) => str(d.fields?.date) === today && str(d.fields?.start))
  if (!todays.length) return Response.json({ today, study: false, sent: 0 })

  const [journals, devices] = await Promise.all([list('journals'), list('push')])
  const wrote = new Set(
    journals
      .filter((d) => str(d.fields?.date) === today && str(d.fields?.body).trim())
      .map((d) => decodeURIComponent(d.name.split('/').pop() ?? '').split('__')[1]),
  )
  const targets = devices.filter((d) => {
    const f = d.fields ?? {}
    const uid = str(f.uid)
    const kinds = (f.kinds?.arrayValue?.values ?? []).map(str)
    const before = Date.parse(f.updatedAt?.timestampValue ?? '') < JOURNAL_KIND_SINCE
    return uid && !wrote.has(uid) && (kinds.includes('journal') || before) && str(f.endpoint).startsWith('https://')
  })

  setVapidDetails(process.env.VAPID_SUBJECT || 'https://mylink.vercel.app', pub, priv)
  const title = str(todays[0].fields?.title)
  const message = JSON.stringify({ title: '오늘 일지 쓰셨나요?', body: `${title ? `오늘 ${title}, ` : ''}기억이 생생할 때 몇 줄만 남겨 주세요.`, url: '/map', tag: 'journal' })
  const results = await Promise.allSettled(
    targets.map((d) => {
      const f = d.fields ?? {}
      return sendNotification({ endpoint: str(f.endpoint), keys: { p256dh: str(f.p256dh), auth: str(f.auth) } }, message, { TTL: 60 * 60 * 6 })
    }),
  )
  const sent = results.filter((r) => r.status === 'fulfilled').length
  return Response.json({ today, study: true, sent, failed: results.length - sent })
}
