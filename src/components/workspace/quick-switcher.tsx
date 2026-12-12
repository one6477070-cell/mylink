'use client'

import {
  BookOpenText,
  CalendarDays,
  FilePlus2,
  FileText,
  LayoutDashboard,
  MessageSquareText,
  NotebookPen,
  SquareUserRound,
  StickyNote,
  type LucideIcon,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { POST_KINDS } from '@/lib/entries'
import { fragmentLabel } from '@/lib/graph'
import { cleanKeyword, displayThought, keywordId, keywordKey, matchesQuery } from '@/lib/keyword'
import { cn } from '@/lib/utils'
import { useWs, type TabInput } from './context'

type Row = {
  key: string
  group: string
  icon: LucideIcon
  title: string
  /** 찾은 말 앞뒤 */
  snippet?: string
  open: TabInput | null
}

const PER_GROUP = 5

/** 찾은 말 앞뒤를 짧게 */
function around(text: string, query: string): string | undefined {
  const plain = displayThought(text).replace(/\s+/g, ' ')
  const q = query.trim().toLowerCase()
  const at = plain.toLowerCase().indexOf(q)
  if (at < 0) return plain.slice(0, 60) || undefined
  const from = Math.max(0, at - 20)
  return `${from > 0 ? '…' : ''}${plain.slice(from, at + q.length + 40)}${at + q.length + 40 < plain.length ? '…' : ''}`
}

/**
 * 찾기 (⌘O): 노트 제목으로 열고, 없으면 새로 만든다.
 * 글을 적으면 모든 칸에서 찾는다: 노트, 일지, 피드백, 이야기거리, 배우 페이지, 매뉴얼, 일정. 종류별로 묶어 보여 준다
 */
export function QuickSwitcher({ onClose }: { onClose: () => void }) {
  const ws = useWs()
  const [q, setQ] = useState('')
  const [index, setIndex] = useState(0)
  const query = q.trim()

  const rows = useMemo((): Row[] => {
    const m = ws.model
    if (!query) {
      // 최근에 바뀐 개념 노트
      return m.fragments
        .filter((f) => f.kind === 'keyword')
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .slice(0, 8)
        .map((f) => ({ key: `n:${f.id}`, group: '최근 노트', icon: FileText, title: fragmentLabel(f, 60), open: { kind: 'note', id: f.id } }))
    }
    const has = (s: string) => matchesQuery(s, query)
    const out: Row[] = []
    const push = (list: Row[]) => out.push(...list.slice(0, PER_GROUP))

    // 제목이 맞는 노트를 먼저, 그다음 본문이 맞는 노트
    const notes = m.fragments
      .filter((f) => has(f.kind === 'thought' ? displayThought(f.text) : f.text) || (f.kind === 'keyword' && has(f.body)))
      .sort((a, b) => Number(has(b.kind === 'keyword' ? b.text : '')) - Number(has(a.kind === 'keyword' ? a.text : '')) || b.updatedAt - a.updatedAt)
    push(
      notes.map((f) => ({
        key: `n:${f.id}`,
        group: '노트',
        icon: f.kind === 'thought' ? StickyNote : FileText,
        title: fragmentLabel(f, 60),
        snippet: f.kind === 'keyword' && !has(f.text) ? around(f.body, query) : undefined,
        open: { kind: 'note', id: f.id },
      })),
    )
    push(
      m.journals
        .filter((j) => has(j.body))
        .map((j) => ({
          key: `j:${j.id}`,
          group: '훈련 일지',
          icon: NotebookPen,
          title: `${j.date.slice(5).replace('-', '.')} ${j.createdBy.uid === ws.user.uid ? '내' : j.createdBy.name} 일지`,
          snippet: around(j.body, query),
          open: { kind: 'journal', date: j.date, uid: j.createdBy.uid },
        })),
    )
    push(
      m.feedback
        .filter((x) => has(x.body) || has(x.to.name))
        .map((x) => ({
          key: `f:${x.id}`,
          group: '피드백',
          icon: MessageSquareText,
          title: `${x.createdBy.name} → ${x.to.name} · ${x.date.slice(5).replace('-', '.')}`,
          snippet: around(x.body, query),
          open: { kind: 'feedback', uid: x.to.uid },
        })),
    )
    push(
      m.posts
        .filter((p) => has(p.title) || has(p.body))
        .map((p) => ({
          key: `p:${p.id}`,
          group: '이야기거리',
          icon: LayoutDashboard,
          title: `${POST_KINDS[p.kind].label} · ${p.title}`,
          snippet: has(p.title) ? undefined : around(p.body, query),
          open: { kind: 'board' },
        })),
    )
    push(
      m.people
        .filter((p) => has(p.name) || has(m.profileOf.get(p.uid)?.body ?? ''))
        .map((p) => ({
          key: `a:${p.uid}`,
          group: '배우 페이지',
          icon: SquareUserRound,
          title: `${p.uid === ws.user.uid ? '내' : p.name} 배우 페이지`,
          snippet: has(p.name) ? undefined : around(m.profileOf.get(p.uid)?.body ?? '', query),
          open: { kind: 'actor', uid: p.uid },
        })),
    )
    if (m.manual && has(m.manual.body)) {
      out.push({ key: 'manual', group: '스터디 매뉴얼', icon: BookOpenText, title: '스터디 매뉴얼', snippet: around(m.manual.body, query), open: { kind: 'manual' } })
    }
    push(
      m.events
        .filter((e) => has(e.title) || has(e.place) || has(e.memo))
        .sort((a, b) => b.date.localeCompare(a.date))
        .map((e) => ({ key: `e:${e.id}`, group: '일정', icon: CalendarDays, title: `${e.date.slice(5).replace('-', '.')} ${e.title}`, snippet: e.place || undefined, open: { kind: 'calendar' } })),
    )
    if (keywordKey(query) && !m.byId.has(keywordId(query))) {
      out.push({ key: 'create', group: '새로 만들기', icon: FilePlus2, title: `‘${cleanKeyword(query)}’ 새 노트 만들기`, open: null })
    }
    return out
  }, [ws.model, ws.user.uid, query])

  const current = Math.min(index, Math.max(rows.length - 1, 0))

  const choose = (i: number) => {
    const row = rows[i]
    if (!row) return
    onClose()
    if (row.open) ws.open(row.open)
    else ws.openTitle(cleanKeyword(query))
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-start bg-black/10 px-4 pt-[12vh]" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-label="찾기" className="w-full max-w-xl overflow-hidden rounded-xl border border-line bg-raised shadow-[0_24px_64px_rgb(var(--shadow)/0.2)] md:ml-[18vw]">
        <input
          autoFocus
          value={q}
          onChange={(e) => {
            setQ(e.target.value)
            setIndex(0)
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing || e.keyCode === 229) return
            if (e.key === 'Escape') onClose()
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              setIndex((i) => Math.min(i + 1, rows.length - 1))
            }
            if (e.key === 'ArrowUp') {
              e.preventDefault()
              setIndex((i) => Math.max(i - 1, 0))
            }
            if (e.key === 'Enter') {
              e.preventDefault()
              choose(current)
            }
          }}
          placeholder="모든 칸에서 찾기. 노트 이름이 없으면 새로 만들어요"
          aria-label="찾을 말"
          className="h-12 w-full border-b border-line bg-transparent px-4 text-base text-ink outline-none placeholder:text-ink-3"
        />
        <ul className="thin-scroll max-h-[56vh] overflow-y-auto p-1.5">
          {rows.map((row, i) => (
            <li key={row.key}>
              {(i === 0 || rows[i - 1].group !== row.group) && <p className="px-3 pb-1 pt-2 text-[11px] font-semibold text-ink-3">{row.group}</p>}
              <button
                type="button"
                onPointerEnter={() => setIndex(i)}
                onClick={() => choose(i)}
                className={cn('flex w-full items-start gap-2.5 rounded-md px-3 py-2 text-left text-sm', i === current ? 'bg-accent-soft text-ink' : 'text-ink')}
              >
                <row.icon className="mt-0.5 size-4 shrink-0 text-ink-2" strokeWidth={1.75} aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{row.title}</span>
                  {row.snippet && <span className="block truncate text-xs text-ink-3">{row.snippet}</span>}
                </span>
              </button>
            </li>
          ))}
          {rows.length === 0 && <li className="px-3 py-2 text-sm text-ink-3">맞는 것이 없어요</li>}
        </ul>
        <p className="border-t border-line px-4 py-2 text-xs text-ink-3">↑↓ 고르기 · Enter 열기 · Esc 닫기</p>
      </div>
    </div>
  )
}
