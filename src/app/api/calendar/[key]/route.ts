import { FEED_KEY, buildIcs, type FeedEvent } from '@/lib/ical'

/*
 * 구글 캘린더 구독 주소 (src/lib/ical.ts).
 * 열쇠로 spaces/{id}/feeds/{열쇠} 사본을 읽어 .ics로 내준다. 로그인 없이 읽히는 건 이 사본 한 장뿐이고,
 * 보안 규칙이 목록 보기는 막아서 열쇠를 아는 사람만 읽을 수 있다.
 */

const PROJECT = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? ''
const SPACE = process.env.NEXT_PUBLIC_SPACE_ID || 'main'

type FsValue = {
  stringValue?: string
  nullValue?: null
  integerValue?: string
  doubleValue?: number
  mapValue?: { fields?: Record<string, FsValue> }
  arrayValue?: { values?: FsValue[] }
}

const str = (v: FsValue | undefined) => v?.stringValue ?? ''
const opt = (v: FsValue | undefined) => (v?.stringValue ? v.stringValue : null)

export async function GET(request: Request, ctx: { params: Promise<{ key: string }> }) {
  const key = (await ctx.params).key.replace(/\.ics$/i, '')
  if (!PROJECT || !FEED_KEY.test(key)) return new Response('찾지 못했어요', { status: 404 })

  const url = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/spaces/${SPACE}/feeds/${key}`
  const res = await fetch(url, { cache: 'no-store' })
  if (!res.ok) return new Response('찾지 못했어요', { status: 404 })
  const f = ((await res.json()) as { fields?: Record<string, FsValue> }).fields ?? {}

  const events: FeedEvent[] = (f.events?.arrayValue?.values ?? []).map((v) => {
    const e = v.mapValue?.fields ?? {}
    return { id: str(e.id), date: str(e.date), start: opt(e.start), end: opt(e.end), title: str(e.title), place: str(e.place), memo: str(e.memo) }
  })
  const stamp = Number(f.updatedAt?.integerValue ?? f.updatedAt?.doubleValue ?? Date.now())
  const ics = buildIcs({ name: str(f.name) || '스터디 일정', events, stamp, site: new URL('/map', request.url).toString() })
  return new Response(ics, {
    headers: {
      'content-type': 'text/calendar; charset=utf-8',
      'content-disposition': 'inline; filename="study.ics"',
      'cache-control': 'public, max-age=300',
    },
  })
}
