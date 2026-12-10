import { BODY_MAX, THOUGHT_MAX, cleanKeyword, keywordId, keywordKey, linkId, orderPair } from '../keyword'
import { RELATIONS } from '../relations'
import { journalId } from '../dates'
import { cleanEvent } from '../events'
import { cleanFeedback, cleanPost, cleanProfile } from '../entries'
import { newId } from '../misc'
import type { CalEvent, Feedback, Fragment, Journal, MapData, Post } from '../types'
import { DEMO_USER, createSeed, type DemoState } from './seed'
import type { MapStore } from './types'

// v3: 연기론 스터디 예시 + 노트 본문·관계 종류 + 캘린더·일지
const STORAGE_KEY = 'yeongyeol-jido:demo:v3'

function load(): DemoState | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const v = JSON.parse(raw) as Partial<DemoState>
    return {
      fragments: v.fragments ?? {},
      links: v.links ?? {},
      events: v.events ?? {},
      journals: v.journals ?? {},
      feedback: v.feedback ?? {},
      posts: v.posts ?? {},
      profiles: v.profiles ?? {},
      manual: v.manual ?? null,
    }
  } catch {
    return null
  }
}

/** 체험 모드: 로그인 없이, 이 브라우저(localStorage)에만 저장한다 */
export function createDemoStore(): MapStore {
  let state: DemoState = load() ?? createSeed()
  const listeners = new Set<(data: MapData) => void>()

  const snapshot = (): MapData => ({
    fragments: Object.values(state.fragments),
    links: Object.values(state.links),
    events: Object.values(state.events),
    journals: Object.values(state.journals),
    feedback: Object.values(state.feedback),
    posts: Object.values(state.posts),
    profiles: Object.values(state.profiles),
    manual: state.manual,
    members: [],
  })
  const emit = () => {
    const data = snapshot()
    listeners.forEach((l) => l(data))
  }
  const commit = (next: DemoState) => {
    state = next
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    } catch {
      // 저장 공간이 막혀도 화면에서는 계속 쓸 수 있게 둔다
    }
    emit()
  }

  // 같은 브라우저의 다른 탭에서 바꾼 것도 따라온다
  window.addEventListener('storage', (e) => {
    if (e.key !== STORAGE_KEY) return
    state = load() ?? createSeed()
    emit()
  })

  return {
    mode: 'demo',

    watchUser(cb) {
      cb(DEMO_USER)
      return () => {}
    },
    async signIn() {},
    async signOut() {},
    async isMember() {
      return true
    },
    async join() {},

    watchMap(cb) {
      listeners.add(cb)
      cb(snapshot())
      return () => {
        listeners.delete(cb)
      }
    },

    async addKeyword(user, raw, opts) {
      const text = cleanKeyword(raw)
      const key = keywordKey(text)
      if (!key) throw new Error('키워드를 적어 주세요.')
      const id = keywordId(text)
      const now = Date.now()
      const existing = state.fragments[id]
      if (!existing) {
        const created: Fragment = {
          id,
          kind: 'keyword',
          text,
          key,
          createdBy: user,
          createdAt: now,
          updatedAt: now,
          throwers: { [user.uid]: user.name },
          body: '',
          updatedBy: null,
        }
        commit({ ...state, fragments: { ...state.fragments, [id]: created } })
      } else if (opts?.asThrower !== false && !(user.uid in existing.throwers)) {
        const updated = { ...existing, throwers: { ...existing.throwers, [user.uid]: user.name } }
        commit({ ...state, fragments: { ...state.fragments, [id]: updated } })
      }
      return id
    },

    async addThought(user, raw) {
      const text = raw.trim().slice(0, THOUGHT_MAX)
      if (!text) throw new Error('생각을 적어 주세요.')
      const id = newId('t:')
      const now = Date.now()
      const created: Fragment = {
        id,
        kind: 'thought',
        text,
        key: null,
        createdBy: user,
        createdAt: now,
        updatedAt: now,
        throwers: { [user.uid]: user.name },
        body: '',
        updatedBy: null,
      }
      commit({ ...state, fragments: { ...state.fragments, [id]: created } })
      return id
    },

    async connect(user, a, b, rel = 'related') {
      if (a === b) throw new Error('같은 조각끼리는 이을 수 없어요.')
      if (!state.fragments[a] || !state.fragments[b]) throw new Error('이을 조각을 찾지 못했어요.')
      const id = linkId(a, b, user.uid)
      const from = RELATIONS[rel].directed ? a : null
      const existing = state.links[id]
      if (existing && existing.rel === rel && existing.from === from) return
      const [x, y] = orderPair(a, b)
      const link = existing
        ? { ...existing, rel, from }
        : { id, a: x, b: y, createdBy: user, createdAt: Date.now(), rel, from }
      commit({ ...state, links: { ...state.links, [id]: link } })
    },

    async updateBody(user, id, raw) {
      const f = state.fragments[id]
      if (!f || f.kind !== 'keyword') throw new Error('고칠 노트를 찾지 못했어요.')
      const body = raw.slice(0, BODY_MAX)
      if (body === f.body) return
      const updated = { ...f, body, updatedBy: user, updatedAt: Date.now() }
      commit({ ...state, fragments: { ...state.fragments, [id]: updated } })
    },


    async disconnect(user, id) {
      const link = state.links[id]
      if (!link) return
      if (link.createdBy.uid !== user.uid) throw new Error('내가 이은 선만 끊을 수 있어요.')
      const links = { ...state.links }
      delete links[id]
      commit({ ...state, links })
    },

    async removeFragment(user, id) {
      const f = state.fragments[id]
      if (!f) return
      if (f.createdBy.uid !== user.uid) throw new Error('내가 던진 조각만 지울 수 있어요.')
      const fragments = { ...state.fragments }
      delete fragments[id]
      const links = Object.fromEntries(
        Object.entries(state.links).filter(
          ([, l]) => !((l.a === id || l.b === id) && l.createdBy.uid === user.uid),
        ),
      )
      commit({ ...state, fragments, links })
    },

    async addEvent(user, input) {
      const id = newId('e:')
      const ev: CalEvent = { ...cleanEvent(input), id, createdBy: user, createdAt: Date.now() }
      commit({ ...state, events: { ...state.events, [id]: ev } })
      return id
    },

    async updateEvent(user, id, input) {
      const ev = state.events[id]
      if (!ev) throw new Error('일정을 찾지 못했어요.')
      if (ev.createdBy.uid !== user.uid) throw new Error('내가 올린 일정만 고칠 수 있어요.')
      commit({ ...state, events: { ...state.events, [id]: { ...ev, ...cleanEvent(input) } } })
    },

    async removeEvent(user, id) {
      const ev = state.events[id]
      if (!ev) return
      if (ev.createdBy.uid !== user.uid) throw new Error('내가 올린 일정만 지울 수 있어요.')
      const events = { ...state.events }
      delete events[id]
      commit({ ...state, events })
    },

    async saveJournal(user, date, raw) {
      const id = journalId(date, user.uid)
      const body = raw.slice(0, BODY_MAX)
      const journals = { ...state.journals }
      if (!body.trim()) delete journals[id]
      else {
        const now = Date.now()
        const old = journals[id]
        const j: Journal = { id, date, body, createdBy: user, createdAt: old?.createdAt ?? now, updatedAt: now }
        journals[id] = j
      }
      commit({ ...state, journals })
    },

    async addFeedback(user, input) {
      const id = newId('f:')
      const now = Date.now()
      const f: Feedback = { ...cleanFeedback(input), id, createdBy: user, createdAt: now, updatedAt: now }
      commit({ ...state, feedback: { ...state.feedback, [id]: f } })
      return id
    },

    async updateFeedback(user, id, input) {
      const f = state.feedback[id]
      if (!f) throw new Error('피드백을 찾지 못했어요.')
      if (f.createdBy.uid !== user.uid) throw new Error('내가 쓴 피드백만 고칠 수 있어요.')
      commit({ ...state, feedback: { ...state.feedback, [id]: { ...f, ...cleanFeedback(input), updatedAt: Date.now() } } })
    },

    async removeFeedback(user, id) {
      const f = state.feedback[id]
      if (!f) return
      if (f.createdBy.uid !== user.uid) throw new Error('내가 쓴 피드백만 지울 수 있어요.')
      const feedback = { ...state.feedback }
      delete feedback[id]
      commit({ ...state, feedback })
    },

    async addPost(user, input) {
      const id = newId('p:')
      const now = Date.now()
      const p: Post = { ...cleanPost(input), id, noteId: null, createdBy: user, createdAt: now, updatedAt: now }
      commit({ ...state, posts: { ...state.posts, [id]: p } })
      return id
    },

    async updatePost(user, id, input) {
      const p = state.posts[id]
      if (!p) throw new Error('카드를 찾지 못했어요.')
      if (p.createdBy.uid !== user.uid) throw new Error('내가 올린 카드만 고칠 수 있어요.')
      commit({ ...state, posts: { ...state.posts, [id]: { ...p, ...cleanPost(input), updatedAt: Date.now() } } })
    },

    async removePost(user, id) {
      const p = state.posts[id]
      if (!p) return
      if (p.createdBy.uid !== user.uid) throw new Error('내가 올린 카드만 지울 수 있어요.')
      const posts = { ...state.posts }
      delete posts[id]
      commit({ ...state, posts })
    },

    async markPostNote(_user, id, noteId) {
      const p = state.posts[id]
      if (!p) throw new Error('카드를 찾지 못했어요.')
      commit({ ...state, posts: { ...state.posts, [id]: { ...p, noteId } } })
    },

    async saveProfile(user, body) {
      const p = { body: cleanProfile(body), uid: user.uid, name: user.name, updatedAt: Date.now() }
      commit({ ...state, profiles: { ...state.profiles, [user.uid]: p } })
    },

    async saveManual(user, raw) {
      commit({ ...state, manual: { body: raw.slice(0, BODY_MAX), updatedBy: user, updatedAt: Date.now() } })
    },

    resetDemo() {
      commit(createSeed())
    },

    clearDemo() {
      commit({ fragments: {}, links: {}, events: {}, journals: {}, feedback: {}, posts: {}, profiles: {}, manual: null })
    },
  }
}

