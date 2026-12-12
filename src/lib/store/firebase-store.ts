import { getApps, initializeApp, type FirebaseOptions } from 'firebase/app'
import {
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
} from 'firebase/auth'
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  initializeFirestore,
  limit,
  persistentLocalCache,
  persistentMultipleTabManager,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type Firestore,
  type Query,
  type QueryDocumentSnapshot,
} from 'firebase/firestore'
import { BODY_MAX, THOUGHT_MAX, cleanKeyword, keywordId, keywordKey, linkId, orderPair } from '../keyword'
import { RELATIONS, toRelation } from '../relations'
import { journalId } from '../dates'
import { cleanEvent } from '../events'
import { FEED_KEY, newFeedKey, toFeedEvents } from '../ical'
import { todayKey } from '../dates'
import { cleanFeedback, cleanName, cleanPost, cleanProfile, cleanReply, toPostKind } from '../entries'
import { displayThought } from '../keyword'
import { normalizeSettings } from '../settings'
import type { CalEvent, Feedback, Fragment, Journal, Link, Manual, MapData, Person, Post, Profile, Reply, Revision, RevisionTarget, TrashItem, TrashKind } from '../types'
import { EditConflict, keepRevision, type MapStore } from './types'

/*
 * Firestore 구조 (firestore.rules와 함께 바꾼다)
 *
 * spaces/{spaceId}                     작품(공간). 1단계는 main 하나
 *   secrets/join      { code }          초대 코드. 아무도 못 읽음, 콘솔에서 직접 만든다
 *   members/{uid}     { name, code, joinedAt }
 *   fragments/{id}    조각. 키워드(개념 노트)는 id가 "k:정리된키워드"라서 같은 키워드는 한 문서로 모인다
 *                     개념 노트는 body(본문)와 updatedBy(마지막으로 고친 사람)를 가진다
 *   links/{id}        연결. id = "작은id__큰id__이은사람uid". rel(관계 종류), from(화살표 시작)
 *   events/{id}       공유 캘린더 일정 { date, start, end, title, place, memo, createdBy, createdAt }
 *   calendar/feed     구글 캘린더 구독 주소의 열쇠 { key } (멤버만 읽음, 바꾸기는 운영진)
 *   feeds/{key}       구독용 일정 사본 { name, events, updatedAt } (열쇠를 알면 로그인 없이 읽힘)
 *   journals/{id}     훈련 일지. id = "YYYY-MM-DD__uid" { date, body, createdBy, createdAt, updatedAt }
 *   feedback/{id}     피드백 보관함 { date, to, eventId, body, createdBy, createdAt, updatedAt }
 *   posts/{id}        이야기거리 카드 { kind, title, date, eventId, body, noteId, createdBy, createdAt, updatedAt }
 *                     noteId('노트로 만들기')는 누구나 적는다
 *   profiles/{uid}    배우 페이지 { name, body, createdBy, updatedAt }. 본인만 쓴다
 *   pages/manual      스터디 매뉴얼 { body, updatedBy, updatedAt }. 누구나 고친다
 *   fragments/{id}/revisions/{rid}, pages/manual/revisions/{rid}
 *                     수정 이력: 덮어쓰기 전 본문 { body, by, at, savedBy }. 지우거나 고칠 수 없다
 *   trash/{id}        휴지통 { kind, label, targetId, data, links, deletedBy, deletedAt }. 지운 사람만 보고 되돌린다
 *   replies/{id}      한 줄 답글 { target: 'post'|'feedback', targetId, body, createdBy, createdAt }. 쓴 사람만 지운다
 *   spaces/{spaceId}.admins  운영진 uid 목록 (콘솔에서 넣는다). 멤버 빼기, 매뉴얼 잠그기(pages/manual.locked)
 *   members/{uid}.name       본인만 바꾼다 (스터디에서 쓸 이름)
 *   settings/{uid}    내 화면 설정 { theme, fontSize, wide, font, home, pinned, ribbonOrder, ribbonHidden, mobileStyle, mobileOrder, mobileHidden, hotkeys, recent, livePreview, updatedAt }
 *                     본인만 읽고 쓴다 (src/lib/settings.ts)
 *   push/{기기 id}     푸시 알림 구독 { uid, endpoint, p256dh, auth, kinds, device, updatedAt }
 *                     멤버가 읽고(/api/push가 멤버의 토큰으로 읽어 보낸다), 쓰기·지우기는 본인만 (src/lib/push.ts)
 */

const toMs = (v: unknown) =>
  v instanceof Timestamp ? v.toMillis() : typeof v === 'number' ? v : Date.now()

const UNKNOWN: Person = { uid: 'unknown', name: '알 수 없음' }

function toFragment(d: QueryDocumentSnapshot<DocumentData>): Fragment {
  const v = d.data({ serverTimestamps: 'estimate' })
  return {
    id: d.id,
    kind: v.kind === 'thought' ? 'thought' : 'keyword',
    text: String(v.text ?? ''),
    key: typeof v.key === 'string' ? v.key : null,
    createdBy: v.createdBy ?? UNKNOWN,
    createdAt: toMs(v.createdAt),
    updatedAt: toMs(v.updatedAt),
    throwers: v.throwers ?? {},
    body: typeof v.body === 'string' ? v.body : '',
    updatedBy: v.updatedBy ?? null,
    aliases: Array.isArray(v.aliases) ? v.aliases.filter((a: unknown): a is string => typeof a === 'string') : [],
  }
}

function toEvent(d: QueryDocumentSnapshot<DocumentData>): CalEvent {
  const v = d.data({ serverTimestamps: 'estimate' })
  return {
    id: d.id,
    date: String(v.date ?? ''),
    start: typeof v.start === 'string' ? v.start : null,
    end: typeof v.end === 'string' ? v.end : null,
    title: String(v.title ?? ''),
    place: String(v.place ?? ''),
    memo: String(v.memo ?? ''),
    createdBy: v.createdBy ?? UNKNOWN,
    createdAt: toMs(v.createdAt),
  }
}

function toJournal(d: QueryDocumentSnapshot<DocumentData>): Journal {
  const v = d.data({ serverTimestamps: 'estimate' })
  return {
    id: d.id,
    date: String(v.date ?? d.id.split('__')[0]),
    body: String(v.body ?? ''),
    createdBy: v.createdBy ?? UNKNOWN,
    createdAt: toMs(v.createdAt),
    updatedAt: toMs(v.updatedAt),
  }
}

function toFeedback(d: QueryDocumentSnapshot<DocumentData>): Feedback {
  const v = d.data({ serverTimestamps: 'estimate' })
  return {
    id: d.id,
    date: String(v.date ?? ''),
    to: v.to ?? UNKNOWN,
    eventId: typeof v.eventId === 'string' ? v.eventId : null,
    body: String(v.body ?? ''),
    createdBy: v.createdBy ?? UNKNOWN,
    createdAt: toMs(v.createdAt),
    updatedAt: toMs(v.updatedAt),
  }
}

function toPost(d: QueryDocumentSnapshot<DocumentData>): Post {
  const v = d.data({ serverTimestamps: 'estimate' })
  return {
    id: d.id,
    kind: toPostKind(v.kind),
    title: String(v.title ?? ''),
    date: String(v.date ?? ''),
    eventId: typeof v.eventId === 'string' ? v.eventId : null,
    body: String(v.body ?? ''),
    noteId: typeof v.noteId === 'string' ? v.noteId : null,
    createdBy: v.createdBy ?? UNKNOWN,
    createdAt: toMs(v.createdAt),
    updatedAt: toMs(v.updatedAt),
  }
}

function toProfile(d: QueryDocumentSnapshot<DocumentData>): Profile {
  const v = d.data({ serverTimestamps: 'estimate' })
  return {
    uid: d.id,
    name: String(v.name ?? ''),
    body: String(v.body ?? ''),
    updatedAt: toMs(v.updatedAt),
  }
}

function toReply(d: QueryDocumentSnapshot<DocumentData>): Reply {
  const v = d.data({ serverTimestamps: 'estimate' })
  return {
    id: d.id,
    target: v.target === 'feedback' ? 'feedback' : 'post',
    targetId: String(v.targetId ?? ''),
    body: String(v.body ?? ''),
    createdBy: v.createdBy ?? UNKNOWN,
    createdAt: toMs(v.createdAt),
  }
}

/** 연습실 인터넷이 끊겨도 쓰도록 브라우저에 저장해 둔다 (여러 탭 함께). 안 되는 브라우저면 그냥 쓴다 */
function openDb(app: ReturnType<typeof initializeApp>): Firestore {
  try {
    return initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) })
  } catch {
    return getFirestore(app)
  }
}

function toLink(d: QueryDocumentSnapshot<DocumentData>): Link {
  const v = d.data({ serverTimestamps: 'estimate' })
  return {
    id: d.id,
    a: String(v.a),
    b: String(v.b),
    createdBy: v.createdBy ?? UNKNOWN,
    createdAt: toMs(v.createdAt),
    rel: toRelation(v.rel),
    from: typeof v.from === 'string' ? v.from : null,
  }
}


/** 팀 모드: 구글 로그인 + Firestore. 팀 자료는 초대 코드로 들어온 멤버만 본다 */
export function createFirebaseStore(options: FirebaseOptions, spaceId: string): MapStore {
  const app = getApps()[0] ?? initializeApp(options)
  const auth = getAuth(app)
  const db = openDb(app)

  const fragmentsCol = collection(db, 'spaces', spaceId, 'fragments')
  const linksCol = collection(db, 'spaces', spaceId, 'links')
  const eventsCol = collection(db, 'spaces', spaceId, 'events')
  const journalsCol = collection(db, 'spaces', spaceId, 'journals')
  const feedbackCol = collection(db, 'spaces', spaceId, 'feedback')
  const postsCol = collection(db, 'spaces', spaceId, 'posts')
  const profilesCol = collection(db, 'spaces', spaceId, 'profiles')
  const membersCol = collection(db, 'spaces', spaceId, 'members')
  const manualRef = doc(db, 'spaces', spaceId, 'pages', 'manual')
  const memberRef = (uid: string) => doc(db, 'spaces', spaceId, 'members', uid)
  const settingsRef = (uid: string) => doc(db, 'spaces', spaceId, 'settings', uid)
  const pushRef = (id: string) => doc(db, 'spaces', spaceId, 'push', id)
  const feedKeyRef = doc(db, 'spaces', spaceId, 'calendar', 'feed')
  const feedRef = (key: string) => doc(db, 'spaces', spaceId, 'feeds', key)

  const trashCol = collection(db, 'spaces', spaceId, 'trash')
  const repliesCol = collection(db, 'spaces', spaceId, 'replies')
  const spaceRef = doc(db, 'spaces', spaceId)
  const revisionsCol = (t: RevisionTarget) =>
    t.kind === 'note' ? collection(fragmentsCol, t.id, 'revisions') : collection(manualRef, 'revisions')

  // 조각을 지울 때 내가 이은 선을 찾기 위해 마지막으로 받은 연결 목록을 들고 있는다
  let latestLinks: Link[] = []
  let latestFragments: Fragment[] = []
  // 휴지통에 넣을 원래 모습과 되돌릴 때의 확인을 위해 마지막으로 받은 지도
  let latest: Partial<MapData> = {}

  // 구글 캘린더 구독: 열쇠를 아는 이 브라우저가 일정을 바꿀 때마다 사본을 새로 쓴다
  let feedKey: string | null = null
  let feedWritten = ''
  let spaceName: string | null = null
  const readFeedKey = async (): Promise<string | null> => {
    if (feedKey) return feedKey
    const snap = await getDoc(feedKeyRef)
    const key = snap.exists() ? String(snap.data().key ?? '') : ''
    feedKey = FEED_KEY.test(key) ? key : null
    return feedKey
  }
  const writeFeed = async (key: string, force = false) => {
    if (spaceName === null) {
      const snap = await getDoc(spaceRef).catch(() => null)
      spaceName = String(snap?.data()?.name ?? '') || '스터디 일정'
    }
    const events = toFeedEvents(latest.events ?? [], todayKey())
    const body = JSON.stringify(events)
    if (!force && body === feedWritten) return
    await setDoc(feedRef(key), { name: spaceName.slice(0, 40), events, updatedAt: Date.now() })
    feedWritten = body
  }
  /** 구글 캘린더로 바로 복사 (src/lib/gcal.ts). 설정이 없거나 실패해도 일정 저장은 그대로 */
  const syncGoogle = async () => {
    try {
      const token = await auth.currentUser?.getIdToken()
      if (!token) return
      await fetch('/api/gcal', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify({ space: spaceId }),
        keepalive: true,
      })
    } catch {
      // 다음에 일정이 바뀔 때 전체를 다시 맞춘다
    }
  }
  /** 일정이 바뀐 뒤: 주소가 있으면 사본을 새로 쓴다 (실패해도 일정 저장은 그대로) */
  const syncFeed = async () => {
    void syncGoogle()
    try {
      const key = await readFeedKey()
      if (key) await writeFeed(key)
    } catch {
      // 구독 사본은 다음 기회에 다시 쓴다
    }
  }

  /** 지울 문서를 휴지통 문서로 (batch에 함께 넣는다) */
  const trashDoc = (user: Person, kind: TrashKind, label: string, target: { id: string }, links: Link[] = []) => {
    const ref = doc(trashCol)
    const { id: targetId, ...data } = target
    return { ref, value: { kind, label, targetId, data, links, deletedBy: user, deletedAt: Date.now() } }
  }
  const removeWithTrash = async (user: Person, kind: TrashKind, col: ReturnType<typeof collection>, item: { id: string } | undefined, label: string) => {
    if (!item) return ''
    const t = trashDoc(user, kind, label, item)
    const batch = writeBatch(db)
    batch.set(t.ref, t.value)
    batch.delete(doc(col, item.id))
    await batch.commit()
    return t.ref.id
  }

  return {
    mode: 'team',

    watchUser(cb) {
      return onAuthStateChanged(auth, (u) =>
        cb(
          u
            ? { uid: u.uid, name: u.displayName?.trim() || u.email?.split('@')[0] || '이름 없음' }
            : null,
        ),
      )
    },
    async signIn() {
      const provider = new GoogleAuthProvider()
      provider.setCustomParameters({ prompt: 'select_account' })
      await signInWithPopup(auth, provider)
    },
    async signOut() {
      await firebaseSignOut(auth)
    },

    async isMember(user) {
      return (await getDoc(memberRef(user.uid))).exists()
    },
    async join(user, code) {
      // 코드가 맞는지는 보안 규칙이 secrets/join과 비교해서 판단한다
      await setDoc(memberRef(user.uid), {
        name: user.name,
        code: code.trim(),
        joinedAt: serverTimestamp(),
      })
    },

    watchMap(cb, onError, opts) {
      // 모든 묶음을 한 번씩 받은 뒤부터 화면에 넘긴다
      const since = opts?.since ?? null
      const parts: Partial<MapData> = { since }
      const keys: (keyof MapData)[] = ['fragments', 'links', 'events', 'journals', 'feedback', 'posts', 'profiles', 'manual', 'members', 'replies', 'admins']
      const push = () => {
        if (keys.every((k) => k in parts)) cb({ ...parts } as MapData)
      }
      const watch = <K extends keyof MapData>(
        key: K,
        src: Query<DocumentData>,
        map: (d: QueryDocumentSnapshot<DocumentData>) => MapData[K] extends (infer T)[] ? T : never,
      ) =>
        onSnapshot(
          src,
          (s) => {
            const list = s.docs.map(map)
            ;(parts as Record<string, unknown>)[key] = list
            latest = parts
            if (key === 'links') latestLinks = list as Link[]
            if (key === 'fragments') latestFragments = list as Fragment[]
            push()
          },
          onError,
        )
      // 일지·피드백은 쌓이는 기록이라 since부터만 받는다 (date 하나로 거르니 색인이 따로 필요 없다)
      const recent = (col: ReturnType<typeof collection>) => (since ? query(col, where('date', '>=', since)) : col)
      const stops = [
        watch('fragments', fragmentsCol, toFragment),
        watch('links', linksCol, toLink),
        watch('events', eventsCol, toEvent),
        watch('journals', recent(journalsCol), toJournal),
        watch('feedback', recent(feedbackCol), toFeedback),
        watch('posts', postsCol, toPost),
        watch('profiles', profilesCol, toProfile),
        watch('replies', repliesCol, toReply),
        watch('members', membersCol, (d) => ({ uid: d.id, name: String(d.data().name ?? '이름 없음') })),
        onSnapshot(
          manualRef,
          (d) => {
            const v = d.data({ serverTimestamps: 'estimate' })
            const manual: Manual | null = v
              ? { body: String(v.body ?? ''), updatedBy: v.updatedBy ?? null, updatedAt: toMs(v.updatedAt), locked: v.locked === true }
              : null
            parts.manual = manual
            push()
          },
          onError,
        ),
        onSnapshot(
          spaceRef,
          (d) => {
            const admins = d.data()?.admins
            parts.admins = Array.isArray(admins) ? admins.map(String) : []
            push()
          },
          onError,
        ),
      ]
      return () => stops.forEach((stop) => stop())
    },

    watchSettings(user, cb) {
      return onSnapshot(
        settingsRef(user.uid),
        (snap) => cb(snap.exists() ? normalizeSettings(snap.data()) : null),
        // 설정을 못 읽어도 지도는 쓸 수 있게 기본값으로
        () => cb(null),
      )
    },

    // 푸시 알림: 공개 키가 있어야 켤 수 있다 (Vercel 환경 변수 NEXT_PUBLIC_VAPID_PUBLIC_KEY)
    pushReady: Boolean(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY),
    async getPushDevice(user, id) {
      const snap = await getDoc(pushRef(id))
      if (!snap.exists()) return null
      const d = snap.data()
      if (d.uid !== user.uid) return null
      return { id, endpoint: d.endpoint, p256dh: d.p256dh, auth: d.auth, kinds: d.kinds ?? [], device: d.device ?? '' }
    },
    async savePushDevice(user, d) {
      await setDoc(pushRef(d.id), {
        uid: user.uid,
        endpoint: d.endpoint,
        p256dh: d.p256dh,
        auth: d.auth,
        kinds: d.kinds,
        device: d.device.slice(0, 20),
        updatedAt: serverTimestamp(),
      })
    },
    async setPushKinds(_user, id, kinds) {
      await updateDoc(pushRef(id), { kinds, updatedAt: serverTimestamp() })
    },
    async removePushDevice(_user, id) {
      await deleteDoc(pushRef(id))
    },
    async calendarFeed() {
      let key = await readFeedKey()
      if (!key) {
        // 아직 주소가 없으면 처음 연 멤버가 만든다 (규칙: 없을 때만 만들 수 있음)
        const fresh = newFeedKey()
        try {
          await setDoc(feedKeyRef, { key: fresh })
          feedKey = key = fresh
        } catch {
          // 그사이 다른 사람이 먼저 만들었으면 그 주소를 쓴다
          feedKey = null
          key = await readFeedKey()
          if (!key) throw new Error('구독 주소를 만들지 못했어요.')
        }
      }
      await writeFeed(key, true)
      return key
    },
    async resetCalendarFeed() {
      const old = await readFeedKey()
      const fresh = newFeedKey()
      await setDoc(feedKeyRef, { key: fresh })
      feedKey = fresh
      await writeFeed(fresh, true)
      if (old) await deleteDoc(feedRef(old)).catch(() => {})
      return fresh
    },
    async notify(user, m) {
      try {
        const token = await auth.currentUser?.getIdToken()
        if (!token) return
        await fetch('/api/push', {
          method: 'POST',
          headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
          body: JSON.stringify({ space: spaceId, from: user.name, ...m }),
          keepalive: true,
        })
      } catch {
        // 알림이 못 나가도 저장은 이미 됐다
      }
    },

    async saveSettings(user, s) {
      await setDoc(settingsRef(user.uid), { ...normalizeSettings(s), updatedAt: serverTimestamp() })
    },

    async renameMe(user, raw) {
      await updateDoc(memberRef(user.uid), { name: cleanName(raw) })
    },

    async addReply(user, target, targetId, raw) {
      const ref = doc(repliesCol)
      await setDoc(ref, { target, targetId, body: cleanReply(raw), createdBy: user, createdAt: serverTimestamp() })
      return ref.id
    },

    async removeReply(_user, id) {
      await deleteDoc(doc(repliesCol, id))
    },

    async removeMember(user, uid) {
      if (uid === user.uid) throw new Error('나는 뺄 수 없어요.')
      await deleteDoc(memberRef(uid))
    },

    async setManualLock(user, locked) {
      const snap = await getDoc(manualRef)
      if (snap.exists()) await updateDoc(manualRef, { locked })
      else await setDoc(manualRef, { body: '', updatedBy: user, updatedAt: serverTimestamp(), locked })
    },

    async addKeyword(user, raw, opts) {
      const text = cleanKeyword(raw)
      const key = keywordKey(text)
      if (!key) throw new Error('키워드를 적어 주세요.')
      const id = keywordId(text)
      const ref = doc(fragmentsCol, id)
      let made = false
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref)
        made = !snap.exists()
        if (!snap.exists()) {
          tx.set(ref, {
            kind: 'keyword',
            text,
            key,
            createdBy: user,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
            throwers: { [user.uid]: user.name },
            lastThrownAt: serverTimestamp(),
            body: '',
            updatedBy: null,
          })
          return
        }
        const throwers = (snap.data().throwers ?? {}) as Record<string, string>
        if (opts?.asThrower !== false && !(user.uid in throwers)) {
          tx.update(ref, { [`throwers.${user.uid}`]: user.name, lastThrownAt: serverTimestamp() })
        }
      })
      if (made) void this.notify(user, { kind: 'notes', title: `새 개념: ${text}`, body: `${user.name}님이 지도에 새 개념을 만들었어요` })
      return id
    },

    async addThought(user, raw) {
      const text = raw.trim().slice(0, THOUGHT_MAX)
      if (!text) throw new Error('생각을 적어 주세요.')
      const ref = doc(fragmentsCol)
      await setDoc(ref, {
        kind: 'thought',
        text,
        key: null,
        createdBy: user,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        throwers: { [user.uid]: user.name },
        body: '',
        updatedBy: null,
      })
      return ref.id
    },

    async connect(user, a, b, rel = 'related') {
      if (a === b) throw new Error('같은 조각끼리는 이을 수 없어요.')
      const ref = doc(linksCol, linkId(a, b, user.uid))
      const from = RELATIONS[rel].directed ? a : null
      if (latestLinks.some((l) => l.id === ref.id)) {
        await updateDoc(ref, { rel, from })
        return
      }
      const [x, y] = orderPair(a, b)
      await setDoc(ref, { a: x, b: y, createdBy: user, createdAt: serverTimestamp(), rel, from })
    },

    async renameNote(user, id, raw) {
      const title = cleanKeyword(raw)
      if (!keywordKey(title)) throw new Error('제목을 적어 주세요.')
      const taken = latestFragments.find(
        (x) => x.id !== id && x.kind === 'keyword' && (x.id === keywordId(title) || [x.text, ...x.aliases].some((n) => keywordKey(n) === keywordKey(title))),
      )
      if (taken) throw new Error(`‘${taken.text}’ 노트가 이미 그 이름을 써요.`)
      const ref = doc(fragmentsCol, id)
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref)
        if (!snap.exists() || snap.data().kind !== 'keyword') throw new Error('바꿀 노트를 찾지 못했어요.')
        const v = snap.data()
        const old = String(v.text ?? '')
        if (old === title) return
        const before = Array.isArray(v.aliases) ? v.aliases.filter((a: unknown): a is string => typeof a === 'string') : []
        const aliases = [...new Set([...before, old])].filter((n) => keywordKey(n) !== keywordKey(title)).slice(-20)
        tx.update(ref, { text: title, aliases, updatedBy: user, updatedAt: serverTimestamp() })
      })
    },

    async updateBody(user, id, raw, base) {
      const ref = doc(fragmentsCol, id)
      const body = raw.slice(0, BODY_MAX)
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref)
        if (!snap.exists()) throw new Error('고칠 노트를 찾지 못했어요.')
        const v = snap.data()
        const at = toMs(v.updatedAt)
        const by = (v.updatedBy ?? null) as Person | null
        if (base !== undefined && at !== base && by && by.uid !== user.uid) throw new EditConflict(by, at)
        const old = String(v.body ?? '')
        if (old === body) return
        if (old.trim() && keepRevision(by, at, user)) {
          tx.set(doc(collection(ref, 'revisions')), { body: old, by: by ?? v.createdBy ?? UNKNOWN, at, savedBy: user })
        }
        tx.update(ref, { body, updatedBy: user, updatedAt: serverTimestamp() })
      })
    },


    async disconnect(user, id) {
      const link = latestLinks.find((l) => l.id === id)
      if (link && link.createdBy.uid !== user.uid) throw new Error('내가 이은 선만 끊을 수 있어요.')
      await deleteDoc(doc(linksCol, id))
    },

    async addEvent(user, input) {
      const ref = doc(eventsCol)
      await setDoc(ref, { ...cleanEvent(input), createdBy: user, createdAt: serverTimestamp() })
      void syncFeed()
      return ref.id
    },

    async updateEvent(_user, id, input) {
      await updateDoc(doc(eventsCol, id), { ...cleanEvent(input) })
      void syncFeed()
    },

    async removeEvent(user, id) {
      const ev = latest.events?.find((e) => e.id === id)
      const trashId = await removeWithTrash(user, 'event', eventsCol, ev, ev?.title ?? '')
      void syncFeed()
      return trashId
    },

    async saveJournal(user, date, raw) {
      const ref = doc(journalsCol, journalId(date, user.uid))
      const body = raw.slice(0, BODY_MAX)
      if (!body.trim()) {
        await deleteDoc(ref)
        return
      }
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref)
        if (snap.exists()) tx.update(ref, { body, updatedAt: serverTimestamp() })
        else tx.set(ref, { date, body, createdBy: user, createdAt: serverTimestamp(), updatedAt: serverTimestamp() })
      })
    },

    async addFeedback(user, input) {
      const ref = doc(feedbackCol)
      await setDoc(ref, { ...cleanFeedback(input), createdBy: user, createdAt: serverTimestamp(), updatedAt: serverTimestamp() })
      return ref.id
    },

    async updateFeedback(_user, id, input) {
      await updateDoc(doc(feedbackCol, id), { ...cleanFeedback(input), updatedAt: serverTimestamp() })
    },

    async removeFeedback(user, id) {
      const f = latest.feedback?.find((x) => x.id === id)
      return removeWithTrash(user, 'feedback', feedbackCol, f, f ? `${f.to.name}에게 준 피드백` : '')
    },

    async addPost(user, input) {
      const ref = doc(postsCol)
      await setDoc(ref, { ...cleanPost(input), noteId: null, createdBy: user, createdAt: serverTimestamp(), updatedAt: serverTimestamp() })
      return ref.id
    },

    async updatePost(_user, id, input) {
      await updateDoc(doc(postsCol, id), { ...cleanPost(input), updatedAt: serverTimestamp() })
    },

    async removePost(user, id) {
      const p = latest.posts?.find((x) => x.id === id)
      return removeWithTrash(user, 'post', postsCol, p, p?.title ?? '')
    },

    async markPostNote(_user, id, noteId) {
      await updateDoc(doc(postsCol, id), { noteId })
    },

    async saveProfile(user, body) {
      await setDoc(doc(profilesCol, user.uid), {
        body: cleanProfile(body),
        name: user.name,
        createdBy: user,
        updatedAt: serverTimestamp(),
      })
    },

    async saveManual(user, raw, base) {
      const body = raw.slice(0, BODY_MAX)
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(manualRef)
        const v = snap.exists() ? snap.data() : null
        if (v) {
          const at = toMs(v.updatedAt)
          const by = (v.updatedBy ?? null) as Person | null
          if (base !== undefined && at !== base && by && by.uid !== user.uid) throw new EditConflict(by, at)
          const old = String(v.body ?? '')
          if (old === body) return
          if (old.trim() && by && keepRevision(by, at, user)) tx.set(doc(collection(manualRef, 'revisions')), { body: old, by, at, savedBy: user })
        }
        tx.set(manualRef, { body, updatedBy: user, updatedAt: serverTimestamp(), locked: v?.locked === true })
      })
    },

    async listRevisions(target) {
      const snap = await getDocs(query(revisionsCol(target), orderBy('at', 'desc'), limit(30)))
      return snap.docs.map((d): Revision => {
        const v = d.data()
        return { id: d.id, body: String(v.body ?? ''), by: v.by ?? UNKNOWN, at: toMs(v.at) }
      })
    },

    async listTrash(user) {
      const snap = await getDocs(query(trashCol, where('deletedBy.uid', '==', user.uid)))
      return snap.docs
        .map((d): TrashItem => {
          const v = d.data()
          return {
            id: d.id,
            kind: v.kind,
            label: String(v.label ?? ''),
            targetId: String(v.targetId),
            data: v.data ?? {},
            links: v.links ?? [],
            deletedBy: v.deletedBy,
            deletedAt: toMs(v.deletedAt),
          }
        })
        .sort((x, y) => y.deletedAt - x.deletedAt)
    },

    async restoreTrash(user, id) {
      const ref = doc(trashCol, id)
      const snap = await getDoc(ref)
      if (!snap.exists()) throw new Error('휴지통에서 찾지 못했어요.')
      const v = snap.data()
      const col = { note: fragmentsCol, event: eventsCol, feedback: feedbackCol, post: postsCol }[v.kind as TrashKind]
      const target = doc(col, String(v.targetId))
      if ((await getDoc(target)).exists()) throw new Error('같은 이름의 노트가 이미 있어요. 그 노트를 지운 뒤 되돌려 주세요.')
      const batch = writeBatch(db)
      batch.set(target, v.data ?? {})
      if (v.kind === 'note') {
        const alive = new Set((latest.fragments ?? []).map((f) => f.id).concat(String(v.targetId)))
        for (const l of (v.links ?? []) as Link[]) {
          if (!alive.has(l.a) || !alive.has(l.b)) continue
          const { id: linkDocId, ...rest } = l
          batch.set(doc(linksCol, linkDocId), rest)
        }
      }
      batch.delete(ref)
      await batch.commit()
      if (v.kind === 'event') void syncFeed()
      void user
    },

    async purgeTrash(_user, id) {
      await deleteDoc(doc(trashCol, id))
    },

    async removeFragment(user, id) {
      const f = latest.fragments?.find((x) => x.id === id)
      const mine = latestLinks.filter((l) => (l.a === id || l.b === id) && l.createdBy.uid === user.uid)
      const batch = writeBatch(db)
      batch.delete(doc(fragmentsCol, id))
      for (const l of mine) batch.delete(doc(linksCol, l.id))
      let trashId = ''
      if (f) {
        const t = trashDoc(user, 'note', f.kind === 'keyword' ? f.text : displayThought(f.text).slice(0, 40), f, mine)
        batch.set(t.ref, t.value)
        trashId = t.ref.id
      }
      await batch.commit()
      return trashId
    },
  }
}
