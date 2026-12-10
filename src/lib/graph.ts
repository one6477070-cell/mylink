import { PERSON_COLORS } from './colors'
import { displayThought, findTags, findWikiLinks, keywordId } from './keyword'
import type { CalEvent, Feedback, Fragment, Journal, Link, Manual, MapData, Person, Post, Profile } from './types'

/** 목록이나 안내 문구에 쓸 짧은 이름 */
export function fragmentLabel(f: Fragment, max = 40): string {
  const text = f.kind === 'thought' ? displayThought(f.text) : f.text
  return text.length > max ? `${text.slice(0, max - 1)}…` : text
}

/** 이 노트를 [[링크]]로 부른 곳: 다른 개념 노트, 훈련 일지, 발제·담론, 피드백 */
export type Backlink = { kind: 'note' | 'journal' | 'post' | 'feedback'; id: string }

export type PersonInfo = Person & { color: string; firstAt: number }

/** 개념 노트 본문 속 [[링크]]: 저장된 선이 아니라 본문에서 읽어 낸 연결 */
export type Mention = { from: string; to: string }


/** 화면이 쓰는 지도 모델: 원본 데이터에서 연결 수, 외딴 조각, 사람별 색을 계산해 둔다 */
export type MapModel = {
  fragments: Fragment[]
  byId: Map<string, Fragment>
  /** 두 끝이 모두 남아 있는 연결만 */
  links: Link[]
  linksOf: Map<string, Link[]>
  people: PersonInfo[]
  colorOf: (uid: string) => string
  /** 아무도 잇지 않은 외딴 조각 (본문 링크도 없을 때) */
  isolated: Fragment[]
  /** 본문 링크 중 두 끝이 모두 있는 것 */
  mentions: Mention[]
  /** 이 노트를 본문에서 [[링크]]로 부른 다른 노트와 일지 */
  backlinks: Map<string, Backlink[]>
  /** #태그 → 그 태그를 쓴 개념 노트 */
  tags: Map<string, string[]>
  events: CalEvent[]
  journals: Journal[]
  journalById: Map<string, Journal>
  /** 이 노트 본문이 가리키는데 아직 없는 노트 (제목) */
  unresolved: Map<string, string[]>
  /** 피드백: 최근 날짜가 먼저 */
  feedback: Feedback[]
  feedbackById: Map<string, Feedback>
  /** 발제·담론: 최근 날짜가 먼저 */
  posts: Post[]
  postById: Map<string, Post>
  profileOf: Map<string, Profile>
  manual: Manual | null
}

export function buildModel(data: MapData): MapModel {
  const fragments = [...data.fragments].sort((x, y) => x.createdAt - y.createdAt)
  const byId = new Map(fragments.map((f) => [f.id, f]))
  const links = data.links
    .filter((l) => l.a !== l.b && byId.has(l.a) && byId.has(l.b))
    .sort((x, y) => x.createdAt - y.createdAt)

  const linksOf = new Map<string, Link[]>(fragments.map((f) => [f.id, []]))
  for (const l of links) {
    linksOf.get(l.a)?.push(l)
    linksOf.get(l.b)?.push(l)
  }

  // 본문 링크와 백링크
  const mentions: Mention[] = []
  const backlinks = new Map<string, Backlink[]>()
  const unresolved = new Map<string, string[]>()
  const touched = new Set<string>()
  const addBack = (to: string, from: Backlink) => {
    const list = backlinks.get(to) ?? []
    if (!list.some((b) => b.kind === from.kind && b.id === from.id)) list.push(from)
    backlinks.set(to, list)
  }
  const tags = new Map<string, string[]>()
  for (const f of fragments) {
    if (f.kind !== 'keyword' || !f.body) continue
    for (const tag of findTags(f.body)) tags.set(tag, [...(tags.get(tag) ?? []), f.id])
    for (const label of findWikiLinks(f.body)) {
      const to = keywordId(label)
      if (to === f.id) continue
      if (!byId.has(to)) {
        unresolved.set(f.id, [...(unresolved.get(f.id) ?? []), label])
        continue
      }
      mentions.push({ from: f.id, to })
      touched.add(f.id).add(to)
      addBack(to, { kind: 'note', id: f.id })
    }
  }
  const journals = [...(data.journals ?? [])].sort((x, y) => y.date.localeCompare(x.date) || x.createdAt - y.createdAt)
  for (const j of journals) {
    for (const label of findWikiLinks(j.body)) {
      const to = keywordId(label)
      if (byId.has(to)) addBack(to, { kind: 'journal', id: j.id })
    }
  }
  const events = [...(data.events ?? [])]
  const feedback = [...(data.feedback ?? [])].sort((x, y) => y.date.localeCompare(x.date) || y.createdAt - x.createdAt)
  const posts = [...(data.posts ?? [])].sort((x, y) => y.date.localeCompare(x.date) || y.createdAt - x.createdAt)
  const profiles = data.profiles ?? []
  const mentionIn = (body: string, from: Backlink) => {
    for (const label of findWikiLinks(body)) {
      const to = keywordId(label)
      if (byId.has(to)) addBack(to, from)
    }
  }
  for (const p of posts) mentionIn(p.body, { kind: 'post', id: p.id })
  for (const x of feedback) mentionIn(x.body, { kind: 'feedback', id: x.id })

  // 사람별 색: 지도에 처음 나타난 순서대로 테이프 색을 나눠 준다
  const first = new Map<string, PersonInfo>()
  const touch = (p: Person, at: number) => {
    const seen = first.get(p.uid)
    if (!seen || at < seen.firstAt) first.set(p.uid, { ...p, color: '', firstAt: at })
  }
  for (const f of fragments) {
    touch(f.createdBy, f.createdAt)
    // 같은 키워드를 나중에 던진 사람은 처음 던진 사람보다 뒤로
    for (const [uid, name] of Object.entries(f.throwers)) touch({ uid, name }, f.createdAt + 1)
  }
  for (const l of links) touch(l.createdBy, l.createdAt)
  for (const f of fragments) if (f.updatedBy) touch(f.updatedBy, f.updatedAt)
  for (const j of journals) touch(j.createdBy, j.createdAt)
  for (const e of events) touch(e.createdBy, e.createdAt)
  for (const p of posts) touch(p.createdBy, p.createdAt)
  for (const x of feedback) {
    touch(x.createdBy, x.createdAt)
    touch(x.to, x.createdAt + 1)
  }
  for (const p of profiles) touch({ uid: p.uid, name: p.name }, p.updatedAt)
  // 아직 아무것도 쓰지 않은 멤버도 맨 뒤에 둔다
  for (const m of data.members ?? []) touch(m, Number.MAX_SAFE_INTEGER)
  const people = [...first.values()]
    .sort((x, y) => x.firstAt - y.firstAt || x.uid.localeCompare(y.uid))
    .map((p, i) => ({ ...p, color: PERSON_COLORS[i % PERSON_COLORS.length] }))
  const colors = new Map(people.map((p) => [p.uid, p.color]))

  return {
    fragments,
    byId,
    links,
    linksOf,
    people,
    colorOf: (uid) => colors.get(uid) ?? PERSON_COLORS[0],
    isolated: fragments.filter((f) => (linksOf.get(f.id)?.length ?? 0) === 0 && !touched.has(f.id)),
    mentions,
    backlinks,
    unresolved,
    tags,
    events,
    journals,
    journalById: new Map(journals.map((j) => [j.id, j])),
    feedback,
    feedbackById: new Map(feedback.map((x) => [x.id, x])),
    posts,
    postById: new Map(posts.map((p) => [p.id, p])),
    profileOf: new Map(profiles.map((p) => [p.uid, p])),
    manual: data.manual ?? null,
  }
}

/** 상대 조각 id */
export function otherEnd(link: Link, id: string): string {
  return link.a === id ? link.b : link.a
}

/** 이미 내가 이 두 조각을 이었는지 */
export function hasMyLink(model: MapModel, a: string, b: string, uid: string): boolean {
  return (model.linksOf.get(a) ?? []).some(
    (l) => otherEnd(l, a) === b && l.createdBy.uid === uid,
  )
}

/**
 * 지울 수 있는 조각인지: 내가 만들었고, 다른 사람이 같은 키워드를 던지지 않았고,
 * 다른 사람이 본문을 고치지 않았고, 다른 사람이 이은 선이 없을 때만. (다른 사람의 기록을 함께 지우지 않기 위해)
 */
export function canRemove(model: MapModel, id: string, uid: string): boolean {
  const f = model.byId.get(id)
  if (!f || f.createdBy.uid !== uid) return false
  if (Object.keys(f.throwers).some((t) => t !== uid)) return false
  if (f.updatedBy && f.updatedBy.uid !== uid) return false
  return (model.linksOf.get(id) ?? []).every((l) => l.createdBy.uid === uid)
}
