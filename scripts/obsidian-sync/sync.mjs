#!/usr/bin/env node
/*
 * 연결 지도 → 옵시디언 볼트 (사용자 결정 2026-12-19). 하루 한 번 맥 예약(launchd)으로 돈다.
 *
 * - 사이트 → 볼트 한쪽 방향. 볼트에서 고친 것은 사이트로 가지 않는다.
 * - 넣는 것: 원자 노트(사이트 개념 노트 전부), 일지(내 것), 피드백(나에게 온 것), 나에 대해 알아가기(내 배우 페이지), 매뉴얼
 * - 새로 쓰거나 고친 글만 쓴다. 옵시디언에서 고친 파일은 덮어쓰지 않고 '제목 (사이트 MM-DD).md'로 옆에 둔다.
 * - 사이트에서 지운 글, 볼트에서 옮기거나 지운 파일은 그대로 둔다(다시 만들지 않는다).
 * - 볼트 다른 곳에 제목이나 내용이 비슷한 노트가 있으면 만들지 않고 '겹치는 노트 목록.md'에 짝과 이유를 적는다.
 *
 * 열쇠(서비스 계정 JSON, 읽기 전용 역할)와 설정은 저장소·볼트 밖 ~/.config/yeongyeol-sync/ 에만 둔다.
 * 라이브러리 없이 Node 18+ 만으로 돈다.
 *
 *   node sync.mjs            한 번 돌기
 *   node sync.mjs --dry      쓰지 않고 무엇을 할지만 보여 주기
 */
import { createHash, createSign } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync, renameSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, relative, basename, dirname } from 'node:path'

const DRY = process.argv.includes('--dry')
const CONF_DIR = join(homedir(), '.config', 'yeongyeol-sync')
const conf = JSON.parse(readFileSync(join(CONF_DIR, 'config.json'), 'utf8'))
const KEY = JSON.parse(readFileSync(conf.keyFile ?? join(CONF_DIR, 'key.json'), 'utf8'))
const PROJECT = conf.project ?? KEY.project_id
const SPACE = conf.space ?? 'main'
const VAULT = conf.vault
const FOLDER = conf.folder ?? '연결 지도'
const OUT = join(VAULT, FOLDER)
const STATE_FILE = join(OUT, '.sync-state.json')
const KINDS = { note: '원자 노트', journal: '일지', feedback: '피드백', me: '나에 대해 알아가기', manual: '매뉴얼' }
// 영구 노트 최소 원칙 (사용자 요청 2026-12-20, 매일 적용):
//  - 본문이 거의 없는 개념 노트(글자 10자 미만)는 시험 글로 보고 받지 않는다.
//  - 본문이 짧은 것(60자 미만)은 받되 tags: 확인필요 와 이유를 단다.
//  - config.json의 skip(늘 받지 않기)·review(늘 확인필요, 위 규칙보다 먼저)로 사람이 정한 것을 덮어쓸 수 있다.
//  - config.duet(볼트 안 경로)이 있으면, 새로 들어오거나 거른 것이 있는 날 그 노트 끝에 한 덩어리로 알린다.
const SKIP = new Set((conf.skip ?? []).map((x) => String(x).normalize('NFC')))
const REVIEW = Object.fromEntries(Object.entries(conf.review ?? {}).map(([k, v]) => [k.normalize('NFC'), v]))

const nfc = (s) => String(s ?? '').normalize('NFC')
const sha = (s) => createHash('sha1').update(s).digest('hex').slice(0, 16)
const pad = (n) => String(n).padStart(2, '0')
const seoul = (ms) => {
  const d = new Date(ms + 9 * 3600_000)
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`
}
const today = seoul(Date.now()).slice(0, 10)
const safe = (name) => nfc(name).replace(/[\\/:*?"<>|#^[\]]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || '이름 없음'

// ---------- Firestore 읽기 (REST, 서비스 계정) ----------
async function token() {
  const now = Math.floor(Date.now() / 1000)
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
  const head = b64({ alg: 'RS256', typ: 'JWT' })
  const body = b64({ iss: KEY.client_email, scope: 'https://www.googleapis.com/auth/datastore', aud: KEY.token_uri, iat: now, exp: now + 3600 })
  const sig = createSign('RSA-SHA256').update(`${head}.${body}`).sign(KEY.private_key, 'base64url')
  const r = await fetch(KEY.token_uri, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${head}.${body}.${sig}` }),
  })
  if (!r.ok) throw new Error(`열쇠로 로그인하지 못했어요 (${r.status}) ${await r.text()}`)
  return (await r.json()).access_token
}

const value = (v) => {
  if (!v) return null
  if ('stringValue' in v) return v.stringValue
  if ('integerValue' in v) return Number(v.integerValue)
  if ('doubleValue' in v) return v.doubleValue
  if ('booleanValue' in v) return v.booleanValue
  if ('timestampValue' in v) return Date.parse(v.timestampValue)
  if ('nullValue' in v) return null
  if ('arrayValue' in v) return (v.arrayValue.values ?? []).map(value)
  if ('mapValue' in v) return fields(v.mapValue.fields)
  return null
}
const fields = (f = {}) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, value(v)]))
const BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/spaces/${SPACE}`

async function list(tk, col) {
  const out = []
  let page = ''
  do {
    const r = await fetch(`${BASE}/${col}?pageSize=300${page ? `&pageToken=${encodeURIComponent(page)}` : ''}`, { headers: { authorization: `Bearer ${tk}` } })
    if (!r.ok) throw new Error(`${col}을(를) 읽지 못했어요 (${r.status})`)
    const j = await r.json()
    for (const d of j.documents ?? []) out.push({ id: decodeURIComponent(d.name.split('/').pop()), ...fields(d.fields) })
    page = j.nextPageToken ?? ''
  } while (page)
  return out
}
async function get(tk, path) {
  const r = await fetch(`${BASE}${path ? `/${path}` : ''}`, { headers: { authorization: `Bearer ${tk}` } })
  if (r.status === 404) return null
  if (!r.ok) throw new Error(`${path || '공간'}을(를) 읽지 못했어요 (${r.status})`)
  return fields((await r.json()).fields)
}

// ---------- 사이트 글을 md로 ----------
const REL = {
  related: ['이어짐', '이어짐'], includes: ['하위 개념', '상위 개념'], next: ['다음 단계', '앞 단계'],
  influences: ['영향 받은 쪽', '영향 준 쪽'], develops: ['이어받아 발전시킨 쪽', '바탕'], opposes: ['대립함', '대립함'], similar: ['비슷함', '비슷함'],
}
const props = (o) => ['---', ...Object.entries(o).filter(([, v]) => v !== '' && v != null).map(([k, v]) => `${k}: ${JSON.stringify(String(v))}`), '---', ''].join('\n')

async function siteItems() {
  const tk = await token()
  const space = await get(tk, '')
  const me = conf.me ?? space?.admins?.[0]
  if (!me) throw new Error('내 uid를 몰라요. config.json에 "me"를 적어 주세요.')
  const [frags, links, journals, feedback, replies, profile, manual] = await Promise.all([
    list(tk, 'fragments'), list(tk, 'links'), list(tk, 'journals'), list(tk, 'feedback'), list(tk, 'replies'), get(tk, `profiles/${me}`), get(tk, 'pages/manual'),
  ])
  const byId = new Map(frags.map((f) => [f.id, f]))
  const items = []
  const skipped = []

  for (const f of frags) {
    if (f.kind === 'thought' || !f.text) continue
    if (SKIP.has(f.id) || SKIP.has(nfc(f.text))) {
      skipped.push({ key: `note:${f.id}`, title: nfc(f.text), why: '설정에서 받지 않기로 함' })
      continue
    }
    const len = plain(f.body ?? '').length
    let why = REVIEW[f.id] ?? REVIEW[nfc(f.text)]
    if (!why && len < 10) {
      skipped.push({ key: `note:${f.id}`, title: nfc(f.text), why: len ? `본문이 ${len}자뿐인 시험 글로 보여요` : '본문이 비어 있어요' })
      continue
    }
    if (!why && len < 60) why = `본문이 짧아요(${len}자). 한 가지 주장이 서 있는지 확인해 주세요.`
    const rel = links
      .filter((l) => l.a === f.id || l.b === f.id)
      .map((l) => {
        const other = byId.get(l.a === f.id ? l.b : l.a)
        if (!other || other.kind === 'thought') return ''
        const [out, inn] = REL[l.rel] ?? REL.related
        const side = !l.from ? out : l.from === f.id ? out : inn
        return `- ${side}: [[${nfc(other.text)}]]`
      })
      .filter(Boolean)
    const who = Object.values(f.throwers ?? {}).join(', ') || f.createdBy?.name || ''
    const text =
      props({ 출처: '연결 지도', 사이트_id: f.id, 던진_사람: who, 만든_때: seoul(f.createdAt ?? 0), 고친_때: f.updatedAt ? seoul(f.updatedAt) : '', tags: why ? '확인필요' : '', 확인할_점: why ?? '' }) +
      `${nfc(f.body).trim()}\n${rel.length ? `\n## 사이트에서 이은 관계\n${rel.join('\n')}\n` : ''}`
    items.push({ key: `note:${f.id}`, kind: 'note', title: nfc(f.text), file: safe(f.text), body: nfc(f.body), text, review: why })
  }
  for (const j of journals) {
    if (j.createdBy?.uid !== me || !nfc(j.body).trim()) continue
    const text = props({ 출처: '연결 지도', 날짜: j.date, 고친_때: j.updatedAt ? seoul(j.updatedAt) : '' }) + `${nfc(j.body).trim()}\n`
    items.push({ key: `journal:${j.id}`, kind: 'journal', title: `${j.date} 훈련 일지`, file: `${j.date} 훈련 일지`, body: nfc(j.body), text })
  }
  for (const x of feedback) {
    if (x.to?.uid !== me) continue
    const rs = replies.filter((r) => r.target === 'feedback' && r.targetId === x.id).sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0))
    const from = x.createdBy?.name ?? ''
    const text =
      props({ 출처: '연결 지도', 날짜: x.date, 준_사람: from }) +
      `${nfc(x.body).trim()}\n${rs.length ? `\n## 댓글\n${rs.map((r) => `- ${r.createdBy?.name ?? ''}: ${nfc(r.body)}`).join('\n')}\n` : ''}`
    items.push({ key: `feedback:${x.id}`, kind: 'feedback', title: `${x.date} ${from}의 피드백`, file: `${x.date} ${safe(from)}의 피드백`, body: nfc(x.body), text })
  }
  if (profile && nfc(profile.body).trim()) {
    const text = props({ 출처: '연결 지도 배우 페이지', 고친_때: profile.updatedAt ? seoul(profile.updatedAt) : '' }) + `${nfc(profile.body).trim()}\n`
    items.push({ key: 'me', kind: 'me', title: '내 배우 페이지', file: '내 배우 페이지', body: nfc(profile.body), text })
  }
  if (manual && nfc(manual.body).trim()) {
    const text = props({ 출처: '연결 지도', 고친_때: manual.updatedAt ? seoul(manual.updatedAt) : '', 마지막으로_고친_사람: manual.updatedBy?.name ?? '' }) + `${nfc(manual.body).trim()}\n`
    items.push({ key: 'manual', kind: 'manual', title: '스터디 매뉴얼', file: '스터디 매뉴얼', body: nfc(manual.body), text })
  }
  return { items, skipped }
}

// ---------- 볼트에서 비슷한 노트 찾기 ----------
const PREFIX = /^(연기|연극|연기 연극|훈련|소통|애쭈드|애뛰드|화술|움직임)\s*[-—:]\s*/
const normTitle = (t) => nfc(t).replace(PREFIX, '').replace(/[^\p{L}\p{N}]/gu, '').toLowerCase()
const plain = (s) =>
  nfc(s)
    .replace(/^---[\s\S]*?\n---\n?/, '')
    .replace(/\[\[([^\]|#]*)(?:#[^\]|]*)?(?:\|([^\]]*))?\]\]/g, (_, a, b) => b || a)
    .replace(/[#>*_`~\-\[\]()|!]/g, ' ')
    .replace(/[^\p{L}\p{N}]/gu, '')
const grams = (s, max = 4000) => {
  const set = new Set()
  for (let i = 0; i + 3 <= s.length && set.size < max; i++) set.add(s.slice(i, i + 3))
  return set
}

function vaultIndex() {
  const notes = []
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      if (name.startsWith('.')) continue
      const p = join(dir, name)
      const st = statSync(p)
      if (st.isDirectory()) {
        if (p === OUT) continue
        walk(p)
      } else if (name.endsWith('.md')) {
        const title = nfc(basename(name, '.md'))
        let txt = ''
        try {
          txt = st.size < 2_000_000 ? readFileSync(p, 'utf8') : ''
        } catch {}
        const body = plain(txt)
        notes.push({ path: nfc(relative(VAULT, p)), title, norm: normTitle(title), g: grams(body) })
      }
    }
  }
  walk(VAULT)
  return notes
}

function overlapsOf(item, index) {
  const found = []
  const nt = item.kind === 'note' ? normTitle(item.title) : ''
  const g = grams(plain(item.body))
  for (const n of index) {
    let why = ''
    if (n.title === item.title || n.title === item.file) why = '같은 제목'
    else if (nt.length >= 4 && n.norm.length >= 4 && (n.norm === nt || (Math.min(nt.length, n.norm.length) >= 6 && (n.norm.includes(nt) || nt.includes(n.norm))))) why = `제목이 거의 같음 ('${item.title}' ↔ '${n.title}')`
    else if (g.size >= 30) {
      let hit = 0
      for (const x of g) if (n.g.has(x)) hit++
      const r = hit / g.size
      if (r >= 0.6) why = `사이트 글의 ${Math.round(r * 100)}%가 이 노트에도 있음`
    }
    if (why) found.push({ path: n.path, why })
  }
  return found
}

// ---------- 쓰기 ----------
function main({ items, skipped }) {
  const state = existsSync(STATE_FILE) ? JSON.parse(readFileSync(STATE_FILE, 'utf8')) : { items: {}, overlaps: {} }
  const prevOverlaps = state.overlaps ?? {}
  const prevSkipped = state.skipped ?? {}
  const reviews = []
  const index = vaultIndex()
  const log = { 새로: [], 고침: [], 사본: [], 겹침: [], 옮겨짐: [] }
  const write = (path, text) => {
    if (DRY) return
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(`${path}.tmp`, text)
    renameSync(`${path}.tmp`, path)
  }
  const usedNames = new Set(Object.values(state.items).map((s) => s.path))
  const overlaps = {}

  for (const it of items) {
    const h = sha(it.text)
    const s = state.items[it.key]
    if (!s) {
      const ov = overlapsOf(it, index)
      if (ov.length) {
        overlaps[it.key] = { title: it.title, kind: it.kind, ov }
        continue
      }
      let rel = join(FOLDER, KINDS[it.kind], `${it.file}.md`)
      for (let i = 2; usedNames.has(rel) || existsSync(join(VAULT, rel)); i++) rel = join(FOLDER, KINDS[it.kind], `${it.file} ${i}.md`)
      usedNames.add(rel)
      write(join(VAULT, rel), it.text)
      state.items[it.key] = { path: rel, hash: h, at: today }
      log.새로.push(it.title)
      if (it.review) reviews.push({ title: it.title, path: rel, why: it.review })
      continue
    }
    if (s.hash === h || s.moved) continue
    const abs = join(VAULT, s.path)
    if (!existsSync(abs)) {
      s.moved = true
      log.옮겨짐.push(`${it.title} (${s.path})`)
      continue
    }
    const cur = sha(readFileSync(abs, 'utf8'))
    if (cur === s.hash) {
      write(abs, it.text)
      Object.assign(s, { hash: h, at: today })
      log.고침.push(it.title)
    } else if (s.copyHash !== h) {
      const copy = s.path.replace(/\.md$/, ` (사이트 ${today.slice(5)}).md`)
      write(join(VAULT, copy), it.text)
      s.copyHash = h
      log.사본.push(`${it.title} → ${basename(copy)}`)
    }
  }
  state.overlaps = overlaps
  const newSkipped = skipped.filter((x) => !prevSkipped[x.key] && !state.items[x.key])
  state.skipped = Object.fromEntries(skipped.map((x) => [x.key, x.title]))
  const newOverlaps = Object.entries(overlaps).filter(([k]) => !prevOverlaps[k]).map(([, o]) => o)
  log.겹침 = Object.values(overlaps).map((o) => o.title)

  // 겹치는 노트 목록: 매번 새로 쓴다 (합치거나 지우지 않는다)
  const lines = [
    '# 겹치는 노트 목록',
    '',
    `사이트 글 중 볼트에 이미 비슷한 노트가 있어 새로 만들지 않은 것이에요. 합치거나 지우지 않았어요. (${seoul(Date.now())} 기준)`,
    '',
  ]
  for (const [kind, label] of Object.entries(KINDS)) {
    const list = Object.values(overlaps).filter((o) => o.kind === kind)
    if (!list.length) continue
    lines.push(`## ${label}`, '')
    for (const o of list) for (const v of o.ov) lines.push(`- 사이트 「${o.title}」 ↔ [[${v.path.replace(/\.md$/, '')}|${basename(v.path, '.md')}]] — ${v.why}`)
    lines.push('')
  }
  if (!Object.keys(overlaps).length) lines.push('지금은 겹치는 노트가 없어요.')
  write(join(OUT, '겹치는 노트 목록.md'), lines.join('\n') + '\n')

  const summary = `- ${seoul(Date.now())} · 새로 ${log.새로.length} · 고침 ${log.고침.length} · 사본 ${log.사본.length} · 겹쳐서 건너뜀 ${log.겹침.length}${log.옮겨짐.length ? ` · 옮겨져 둠 ${log.옮겨짐.length}` : ''}`
  const detail = [...log.고침.map((t) => `  - 고침: ${t}`), ...log.사본.map((t) => `  - 옵시디언에서 고친 파일이라 사본으로 둠: ${t}`), ...log.옮겨짐.map((t) => `  - 옮기거나 지운 파일이라 다시 만들지 않음: ${t}`)]
  const LOG = join(OUT, '동기화 기록.md')
  const old = existsSync(LOG) ? readFileSync(LOG, 'utf8').split('\n').slice(4).join('\n').trim() : ''
  write(LOG, ['# 동기화 기록', '', '연결 지도 → 이 볼트, 하루 한 번. 새것이 위에 있어요.', '', summary, ...detail, ...(old ? [old] : [])].join('\n').split('\n').slice(0, 400).join('\n') + '\n')
  // 클로드 듀엣 노트에 알리기: 새로 들어오거나 거른 것이 있는 날만, 노트 끝에 덧붙인다 (원래 글은 건드리지 않는다)
  if (conf.duet && (log.새로.length || newSkipped.length || newOverlaps.length || log.사본.length)) {
    const link = (p) => `[[${nfc(p).replace(/\.md$/, '')}|${basename(p, '.md')}]]`
    const counts = Object.entries(KINDS)
      .map(([k, label]) => [label, items.filter((it) => it.kind === k && log.새로.includes(it.title)).length])
      .filter(([, n]) => n)
      .map(([l, n]) => `${l} ${n}`)
      .join(', ')
    const part = [
      '',
      `## ${today} 연결 지도 → 볼트`,
      log.새로.length ? `- 들어온 글 ${log.새로.length}개: ${counts}` : '',
      newOverlaps.length ? `- 볼트에 비슷한 노트가 있어 안 만든 것 ${newOverlaps.length}개 → [[${FOLDER}/겹치는 노트 목록]]` : '',
      newSkipped.length ? `- 시험 글·빈 글이라 받지 않음: ${newSkipped.map((x) => `${x.title} (${x.why})`).join(', ')}` : '',
      ...reviews.map((r) => `- #확인필요 ${link(r.path)} — ${r.why}`),
      log.사본.length ? `- 옵시디언에서 고친 노트라 사이트 새 글을 사본으로 둠: ${log.사본.join(', ')}` : '',
      reviews.length ? '- [ ] 확인필요 노트 보고 태그 지우거나 옮기기' : '',
    ].filter((x, i) => i < 2 || x)
    const D = join(VAULT, conf.duet)
    if (!DRY && existsSync(D)) writeFileSync(D, readFileSync(D, 'utf8').replace(/\n*$/, '\n') + part.join('\n') + '\n')
    else if (!existsSync(D)) console.log(`클로드 듀엣 노트가 없어요: ${conf.duet}`)
    console.log(part.join('\n'))
  }
  if (!DRY) writeFileSync(STATE_FILE, JSON.stringify(state, null, 1))
  console.log(summary)
  for (const k of ['새로', '고침', '사본', '겹침', '옮겨짐']) if (log[k].length) console.log(`${k}: ${log[k].join(' | ')}`)
}

siteItems()
  .then(main)
  .catch((e) => {
    console.error(`[${seoul(Date.now())}] 실패: ${e.message}`)
    process.exit(1)
  })
