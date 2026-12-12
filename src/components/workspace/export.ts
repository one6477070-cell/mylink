'use client'

import { otherEnd } from '@/lib/graph'
import { POST_KINDS } from '@/lib/entries'
import { RELATIONS } from '@/lib/relations'
import { todayKey } from '@/lib/dates'
import { makeZip } from '@/lib/zip'
import type { Workspace } from './context'

/** 파일 이름에 못 쓰는 글자를 빼고 줄인다 */
function safe(name: string): string {
  return name.replace(/[\\/:*?"<>|#^[\]]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || '이름 없음'
}

/**
 * 내 기록 내려받기: 옵시디언 볼트에 그대로 넣을 수 있는 .md 묶음(.zip).
 * - 개념 노트: 스터디가 함께 쓴 지식이라 전부 (본문 + 관계를 [[링크]]로)
 * - 내 메모, 내 훈련 일지, 나에게 온 피드백, 내가 올린 이야기거리, 내 배우 페이지, 스터디 매뉴얼
 */
export async function exportMine(ws: Workspace): Promise<void> {
  const m = ws.model
  const me = ws.user.uid
  const files: { name: string; text: string }[] = []
  const used = new Set<string>()
  const add = (folder: string, base: string, text: string) => {
    let name = `${folder}/${safe(base)}.md`
    for (let i = 2; used.has(name); i++) name = `${folder}/${safe(base)} ${i}.md`
    used.add(name)
    files.push({ name, text })
  }

  for (const f of m.fragments) {
    if (f.kind === 'keyword') {
      const rel = (m.linksOf.get(f.id) ?? [])
        .map((l) => {
          const o = otherEnd(l, f.id)
          const r = RELATIONS[l.rel]
          const side = !r.directed || !l.from ? r.label : l.from === f.id ? r.out : r.in
          const target = m.byId.get(o)
          return target ? `- ${side}: [[${target.kind === 'keyword' ? target.text : '메모'}]] (${l.createdBy.name})` : ''
        })
        .filter(Boolean)
      const thrown = Object.values(f.throwers).join(', ')
      add('개념 노트', f.text, [`> 던진 사람: ${thrown}`, '', f.body.trim(), rel.length ? `\n## 관계\n${rel.join('\n')}` : ''].join('\n').trim() + '\n')
    } else if (f.createdBy.uid === me) {
      const d = new Date(f.createdAt)
      add('내 메모', `${todayKeyOf(d)} ${f.text.slice(0, 30)}`, f.text + '\n')
    }
  }
  for (const j of m.journals) if (j.createdBy.uid === me) add('내 훈련 일지', j.date, j.body + '\n')

  const received = m.feedback.filter((x) => x.to.uid === me)
  if (received.length) {
    add(
      '',
      '나에게 온 피드백',
      received
        .map((x) => {
          const replies = (m.repliesOf.get(`feedback:${x.id}`) ?? []).map((r) => `  - ${r.createdBy.name}: ${r.body}`).join('\n')
          return `## ${x.date} · ${x.createdBy.name}\n${x.body}${replies ? `\n\n답글\n${replies}` : ''}`
        })
        .join('\n\n'),
    )
  }
  const posts = m.posts.filter((p) => p.createdBy.uid === me)
  if (posts.length) add('', '내가 올린 이야기거리', posts.map((p) => `## ${p.title}\n${POST_KINDS[p.kind].label} · ${p.date}\n\n${p.body}`).join('\n\n'))
  const profile = m.profileOf.get(me)
  if (profile?.body.trim()) add('', '내 배우 페이지', profile.body + '\n')
  if (m.manual?.body.trim()) add('', '스터디 매뉴얼', m.manual.body + '\n')
  add(
    '',
    '읽어 주세요',
    [
      `# 연결 지도에서 내려받은 기록 (${todayKey()})`,
      '',
      '옵시디언 볼트에 이 폴더를 그대로 넣으면 [[링크]]가 이어져요.',
      m.since ? `훈련 일지와 피드백은 ${m.since}부터의 것만 들어 있어요. 더 오래된 것까지 받으려면 일지 모아보기나 피드백 보관함에서 '전부 불러오기'를 누른 뒤 다시 내려받아 주세요.` : null,
      '개념 노트 관계 줄의 괄호는 그 선을 이은 사람이에요.',
    ]
      .filter((l) => l !== null)
      .join('\n'),
  )

  const blob = makeZip(files.map((f) => ({ ...f, name: f.name.replace(/^\//, '') })))
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  // 한글 파일 이름은 브라우저에 따라 무시되어 영문으로 둔다 (안의 파일 이름은 한글 그대로)
  a.download = `yeongyeol-jido-${todayKey()}.zip`
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

function todayKeyOf(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
