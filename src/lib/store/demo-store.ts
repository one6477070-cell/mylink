import { BODY_MAX, THOUGHT_MAX, cleanKeyword, displayThought, keywordId, keywordKey, linkId, orderPair } from '../keyword'
import { normalizeSettings } from '../settings'
import { RELATIONS } from '../relations'
import { journalId } from '../dates'
import { cleanEvent } from '../events'
import { cleanFeedback, cleanName, cleanPost, cleanProfile, cleanReply } from '../entries'
import { newId } from '../misc'
import type { CalEvent, Feedback, Fragment, Journal, Link, Manual, MapData, Person, Post, Reply, Revision, RevisionTarget, TrashItem, TrashKind } from '../types'
import { DEMO_USER, createSeed, type DemoState } from './seed'
import { EditConflict, keepRevision, type MapStore } from './types'

// v3: 연기론 스터디 예시 + 노트 본문·관계 종류 + 캘린더·일지
export const DEMO_STORAGE_KEY = 'yeongyeol-jido:demo:v3'
const STORAGE_KEY = DEMO_STORAGE_KEY
/** 체험 모드의 내 화면 설정 (지도와 따로 둔다: '예시 지우기'에도 남는다) */
const SETTINGS_KEY = 'yeongyeol-jido:demo-settings:v1'

/** 이 브라우저에 저장된 체험 지도 (없으면 null). 팀 지도로 옮길 때도 쓴다 */
export function load(): DemoState | null {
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
      manual: v.manual ? { ...v.manual, locked: v.manual.locked ?? false } : null,
      revisions: v.revisions ?? {},
      trash: v.trash ?? {},
      replies: v.replies ?? {},
      myName: v.myName ?? null,
    }
  } catch {
    return null
  }
}

/** 체험 모드: 로그인 없이, 이 브라우저(localStorage)에만 저장한다 */
export function createDemoStore(): MapStore {
  let state: DemoState = load() ?? createSeed()
  const listeners = new Set<(data: MapData) => void>()
  const me = (): Person => ({ uid: DEMO_USER.uid, name: state.myName ?? DEMO_USER.name })
  const userListeners = new Set<(user: Person) => void>()
  const settingsListeners = new Set<() => void>()

  const snapshot = (): MapData => ({
    fragments: Object.values(state.fragments),
    links: Object.values(state.links),
    events: Object.values(state.events),
    journals: Object.values(state.journals),
    feedback: Object.values(state.feedback),
    posts: Object.values(state.posts),
    profiles: Object.values(state.profiles),
    manual: state.manual,
    members: [me()],
    replies: Object.values(state.replies),
    // 체험 모드에서는 내가 운영진
    admins: [DEMO_USER.uid],
    since: null,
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

  const REVISION_KEEP = 30
  const revKey = (t: RevisionTarget) => (t.kind === 'note' ? `note:${t.id}` : 'manual')
  const withRevision = (key: string, rev: Omit<Revision, 'id'>) => ({
    ...state.revisions,
    [key]: [{ ...rev, id: newId('r:') }, ...(state.revisions[key] ?? [])].slice(0, REVISION_KEEP),
  })
  const toTrash = (user: Person, kind: TrashKind, label: string, target: { id: string }, links: Link[] = []) => {
    const id = newId('x:')
    const { id: targetId, ...data } = target
    const item: TrashItem = { id, kind, label, targetId, data, links, deletedBy: user, deletedAt: Date.now() }
    return { id, trash: { ...state.trash, [id]: item } }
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
      userListeners.add(cb)
      cb(me())
      return () => {
        userListeners.delete(cb)
      }
    },

    watchSettings(_user, cb) {
      const read = () => {
        try {
          const raw = window.localStorage.getItem(SETTINGS_KEY)
          cb(raw ? normalizeSettings(JSON.parse(raw)) : null)
        } catch {
          cb(null)
        }
      }
      read()
      const onStorage = (e: StorageEvent) => {
        if (e.key === SETTINGS_KEY) read()
      }
      settingsListeners.add(read)
      window.addEventListener('storage', onStorage)
      return () => {
        settingsListeners.delete(read)
        window.removeEventListener('storage', onStorage)
      }
    },

    // 체험 모드는 이 브라우저에만 있어서 다른 사람에게 알릴 곳이 없다
    pushReady: false,
    async getPushDevice() {
      return null
    },
    async savePushDevice() {
      throw new Error('체험 모드에서는 알림을 받을 수 없어요. 팀 지도에서 켜 주세요.')
    },
    async setPushKinds() {},
    async removePushDevice() {},
    async notify() {},
    async calendarFeed() {
      return null
    },
    async resetCalendarFeed() {
      return null
    },
    async saveSettings(_user, s) {
      window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(normalizeSettings(s)))
      settingsListeners.forEach((l) => l())
    },

    async renameMe(_user, raw) {
      commit({ ...state, myName: cleanName(raw) })
      userListeners.forEach((l) => l(me()))
    },

    async addReply(user, target, targetId, raw) {
      const id = newId('y:')
      const reply: Reply = { id, target, targetId, body: cleanReply(raw), createdBy: user, createdAt: Date.now() }
      commit({ ...state, replies: { ...state.replies, [id]: reply } })
      return id
    },

    async removeReply(user, id) {
      const r = state.replies[id]
      if (!r) return
      if (r.createdBy.uid !== user.uid) throw new Error('내가 쓴 답글만 지울 수 있어요.')
      const replies = { ...state.replies }
      delete replies[id]
      commit({ ...state, replies })
    },

    async removeMember() {
      throw new Error('체험 모드에는 다른 멤버가 없어요.')
    },

    async setManualLock(_user, locked) {
      const manual: Manual = state.manual ? { ...state.manual, locked } : { body: '', updatedBy: null, updatedAt: Date.now(), locked }
      commit({ ...state, manual })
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
          aliases: [],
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
        aliases: [],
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

    async renameNote(user, id, raw) {
      const f = state.fragments[id]
      if (!f || f.kind !== 'keyword') throw new Error('바꿀 노트를 찾지 못했어요.')
      const title = cleanKeyword(raw)
      if (!keywordKey(title)) throw new Error('제목을 적어 주세요.')
      if (title === f.text) return
      const taken = Object.values(state.fragments).find(
        (x) => x.id !== id && x.kind === 'keyword' && (x.id === keywordId(title) || [x.text, ...(x.aliases ?? [])].some((n) => keywordKey(n) === keywordKey(title))),
      )
      if (taken) throw new Error(`‘${taken.text}’ 노트가 이미 그 이름을 써요.`)
      const aliases = [...new Set([...(f.aliases ?? []), f.text])].filter((n) => keywordKey(n) !== keywordKey(title)).slice(-20)
      const updated = { ...f, text: title, aliases, updatedBy: user, updatedAt: Date.now() }
      commit({ ...state, fragments: { ...state.fragments, [id]: updated } })
    },

    async updateBody(user, id, raw, base) {
      const f = state.fragments[id]
      if (!f || f.kind !== 'keyword') throw new Error('고칠 노트를 찾지 못했어요.')
      if (base !== undefined && f.updatedAt !== base && f.updatedBy && f.updatedBy.uid !== user.uid) {
        throw new EditConflict(f.updatedBy, f.updatedAt)
      }
      const body = raw.slice(0, BODY_MAX)
      if (body === f.body) return
      const revisions = f.body.trim() && keepRevision(f.updatedBy ?? f.createdBy, f.updatedAt, user)
        ? withRevision(`note:${id}`, { body: f.body, by: f.updatedBy ?? f.createdBy, at: f.updatedAt })
        : state.revisions
      const updated = { ...f, body, updatedBy: user, updatedAt: Date.now() }
      commit({ ...state, fragments: { ...state.fragments, [id]: updated }, revisions })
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
      if (!f) return ''
      if (f.createdBy.uid !== user.uid) throw new Error('내가 던진 조각만 지울 수 있어요.')
      const fragments = { ...state.fragments }
      delete fragments[id]
      const mine = (l: Link) => (l.a === id || l.b === id) && l.createdBy.uid === user.uid
      const links = Object.fromEntries(Object.entries(state.links).filter(([, l]) => !mine(l)))
      const t = toTrash(user, 'note', f.kind === 'keyword' ? f.text : displayThought(f.text).slice(0, 40), f, Object.values(state.links).filter(mine))
      commit({ ...state, fragments, links, trash: t.trash })
      return t.id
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
      if (!ev) return ''
      if (ev.createdBy.uid !== user.uid) throw new Error('내가 올린 일정만 지울 수 있어요.')
      const events = { ...state.events }
      delete events[id]
      const t = toTrash(user, 'event', ev.title, ev)
      commit({ ...state, events, trash: t.trash })
      return t.id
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
      if (!f) return ''
      if (f.createdBy.uid !== user.uid) throw new Error('내가 쓴 피드백만 지울 수 있어요.')
      const feedback = { ...state.feedback }
      delete feedback[id]
      const t = toTrash(user, 'feedback', `${f.to.name}에게 준 피드백`, f)
      commit({ ...state, feedback, trash: t.trash })
      return t.id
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
      if (!p) return ''
      if (p.createdBy.uid !== user.uid) throw new Error('내가 올린 카드만 지울 수 있어요.')
      const posts = { ...state.posts }
      delete posts[id]
      const t = toTrash(user, 'post', p.title, p)
      commit({ ...state, posts, trash: t.trash })
      return t.id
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

    async saveManual(user, raw, base) {
      const old = state.manual
      if (old && base !== undefined && old.updatedAt !== base && old.updatedBy && old.updatedBy.uid !== user.uid) {
        throw new EditConflict(old.updatedBy, old.updatedAt)
      }
      const body = raw.slice(0, BODY_MAX)
      if (old && body === old.body) return
      const revisions = old?.body.trim() && old.updatedBy && keepRevision(old.updatedBy, old.updatedAt, user) ? withRevision('manual', { body: old.body, by: old.updatedBy, at: old.updatedAt }) : state.revisions
      commit({ ...state, manual: { body, updatedBy: user, updatedAt: Date.now(), locked: old?.locked ?? false }, revisions })
    },

    async listRevisions(target) {
      return state.revisions[revKey(target)] ?? []
    },

    async listTrash(user) {
      return Object.values(state.trash)
        .filter((t) => t.deletedBy.uid === user.uid)
        .sort((x, y) => y.deletedAt - x.deletedAt)
    },

    async restoreTrash(user, id) {
      const t = state.trash[id]
      if (!t) throw new Error('휴지통에서 찾지 못했어요.')
      if (t.deletedBy.uid !== user.uid) throw new Error('내가 지운 것만 되돌릴 수 있어요.')
      const doc = { ...t.data, id: t.targetId }
      const trash = { ...state.trash }
      delete trash[id]
      const next = { ...state, trash }
      if (t.kind === 'note') {
        if (state.fragments[t.targetId]) throw new Error('같은 이름의 노트가 이미 있어요. 그 노트를 지운 뒤 되돌려 주세요.')
        next.fragments = { ...state.fragments, [t.targetId]: doc as Fragment }
        const links = { ...state.links }
        for (const l of t.links) if (next.fragments[l.a] && next.fragments[l.b]) links[l.id] = l
        next.links = links
      } else if (t.kind === 'event') next.events = { ...state.events, [t.targetId]: doc as CalEvent }
      else if (t.kind === 'feedback') next.feedback = { ...state.feedback, [t.targetId]: doc as Feedback }
      else next.posts = { ...state.posts, [t.targetId]: doc as Post }
      commit(next)
    },

    async purgeTrash(user, id) {
      const t = state.trash[id]
      if (!t || t.deletedBy.uid !== user.uid) return
      const trash = { ...state.trash }
      delete trash[id]
      commit({ ...state, trash })
    },

    resetDemo() {
      commit({ ...createSeed(), myName: state.myName })
    },

    clearDemo() {
      commit({ fragments: {}, links: {}, events: {}, journals: {}, feedback: {}, posts: {}, profiles: {}, manual: null, revisions: {}, trash: {}, replies: {}, myName: state.myName })
    },
  }
}

