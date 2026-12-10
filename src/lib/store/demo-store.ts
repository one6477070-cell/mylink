import { BODY_MAX, THOUGHT_MAX, cleanKeyword, keywordId, keywordKey, linkId, orderPair } from '../keyword'
import { RELATIONS } from '../relations'
import { newId } from '../misc'
import type { Fragment, MapData } from '../types'
import { DEMO_USER, createSeed, type DemoState } from './seed'
import type { MapStore } from './types'

// v2: 연기론 스터디 예시 + 노트 본문·관계 종류
const STORAGE_KEY = 'yeongyeol-jido:demo:v2'

function load(): DemoState | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    return raw ? (JSON.parse(raw) as DemoState) : null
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

    resetDemo() {
      commit(createSeed())
    },
  }
}
