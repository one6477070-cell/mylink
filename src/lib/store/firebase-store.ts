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
  getFirestore,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type DocumentData,
  type QueryDocumentSnapshot,
} from 'firebase/firestore'
import { BODY_MAX, THOUGHT_MAX, cleanKeyword, keywordId, keywordKey, linkId, orderPair } from '../keyword'
import { RELATIONS, toRelation } from '../relations'
import { journalId } from '../dates'
import { cleanEvent } from '../events'
import { cleanFeedback, cleanPost, cleanProfile, toPostKind } from '../entries'
import type { CalEvent, Feedback, Fragment, Journal, Link, Manual, MapData, Person, Post, Profile } from '../types'
import type { MapStore } from './types'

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
 *   journals/{id}     훈련 일지. id = "YYYY-MM-DD__uid" { date, body, createdBy, createdAt, updatedAt }
 *   feedback/{id}     피드백 보관함 { date, to, eventId, body, createdBy, createdAt, updatedAt }
 *   posts/{id}        이야기거리 카드 { kind, title, date, eventId, body, noteId, createdBy, createdAt, updatedAt }
 *                     noteId('노트로 만들기')는 누구나 적는다
 *   profiles/{uid}    배우 페이지 { name, body, createdBy, updatedAt }. 본인만 쓴다
 *   pages/manual      스터디 매뉴얼 { body, updatedBy, updatedAt }. 누구나 고친다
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
  const db = getFirestore(app)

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

  // 조각을 지울 때 내가 이은 선을 찾기 위해 마지막으로 받은 연결 목록을 들고 있는다
  let latestLinks: Link[] = []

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

    watchMap(cb, onError) {
      // 모든 묶음을 한 번씩 받은 뒤부터 화면에 넘긴다
      const parts: Partial<MapData> = {}
      const keys: (keyof MapData)[] = ['fragments', 'links', 'events', 'journals', 'feedback', 'posts', 'profiles', 'manual', 'members']
      const push = () => {
        if (keys.every((k) => k in parts)) cb(parts as MapData)
      }
      const watch = <K extends keyof MapData>(
        key: K,
        col: ReturnType<typeof collection>,
        map: (d: QueryDocumentSnapshot<DocumentData>) => MapData[K] extends (infer T)[] ? T : never,
      ) =>
        onSnapshot(
          col,
          (s) => {
            const list = s.docs.map(map)
            ;(parts as Record<string, unknown>)[key] = list
            if (key === 'links') latestLinks = list as Link[]
            push()
          },
          onError,
        )
      const stops = [
        watch('fragments', fragmentsCol, toFragment),
        watch('links', linksCol, toLink),
        watch('events', eventsCol, toEvent),
        watch('journals', journalsCol, toJournal),
        watch('feedback', feedbackCol, toFeedback),
        watch('posts', postsCol, toPost),
        watch('profiles', profilesCol, toProfile),
        watch('members', membersCol, (d) => ({ uid: d.id, name: String(d.data().name ?? '이름 없음') })),
        onSnapshot(
          manualRef,
          (d) => {
            const v = d.data({ serverTimestamps: 'estimate' })
            const manual: Manual | null = v
              ? { body: String(v.body ?? ''), updatedBy: v.updatedBy ?? null, updatedAt: toMs(v.updatedAt) }
              : null
            parts.manual = manual
            push()
          },
          onError,
        ),
      ]
      return () => stops.forEach((stop) => stop())
    },

    async addKeyword(user, raw, opts) {
      const text = cleanKeyword(raw)
      const key = keywordKey(text)
      if (!key) throw new Error('키워드를 적어 주세요.')
      const id = keywordId(text)
      const ref = doc(fragmentsCol, id)
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref)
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

    async updateBody(user, id, raw) {
      await updateDoc(doc(fragmentsCol, id), {
        body: raw.slice(0, BODY_MAX),
        updatedBy: user,
        updatedAt: serverTimestamp(),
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
      return ref.id
    },

    async updateEvent(_user, id, input) {
      await updateDoc(doc(eventsCol, id), { ...cleanEvent(input) })
    },

    async removeEvent(_user, id) {
      await deleteDoc(doc(eventsCol, id))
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

    async removeFeedback(_user, id) {
      await deleteDoc(doc(feedbackCol, id))
    },

    async addPost(user, input) {
      const ref = doc(postsCol)
      await setDoc(ref, { ...cleanPost(input), noteId: null, createdBy: user, createdAt: serverTimestamp(), updatedAt: serverTimestamp() })
      return ref.id
    },

    async updatePost(_user, id, input) {
      await updateDoc(doc(postsCol, id), { ...cleanPost(input), updatedAt: serverTimestamp() })
    },

    async removePost(_user, id) {
      await deleteDoc(doc(postsCol, id))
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

    async saveManual(user, raw) {
      await setDoc(manualRef, { body: raw.slice(0, BODY_MAX), updatedBy: user, updatedAt: serverTimestamp() })
    },

    async removeFragment(user, id) {
      const batch = writeBatch(db)
      batch.delete(doc(fragmentsCol, id))
      for (const l of latestLinks) {
        if ((l.a === id || l.b === id) && l.createdBy.uid === user.uid) {
          batch.delete(doc(linksCol, l.id))
        }
      }
      await batch.commit()
    },
  }
}
