'use client'

import {
  BookOpenText,
  FileText,
  Hash,
  LayoutDashboard,
  MessageSquareText,
  NotebookPen,
  SquareUserRound,
  StickyNote,
  Waypoints,
  type LucideIcon,
} from 'lucide-react'
import { useMemo } from 'react'
import { POST_KINDS } from '@/lib/entries'
import { fragmentLabel } from '@/lib/graph'
import { displayThought } from '@/lib/keyword'
import { allTags, hasTag, tagKey } from '@/lib/tags'
import { Button } from '@/components/ui/button'
import { ViewHeader } from './bits'
import { useWs, type TabInput } from './context'

type Row = { key: string; icon: LucideIcon; title: string; snippet: string; open: TabInput }

/** 태그가 있는 줄을 짧게 */
function lineWith(text: string, tag: string): string {
  const q = `#${tagKey(tag)}`
  const line = text.split('\n').find((l) => l.toLowerCase().includes(q)) ?? text
  const plain = displayThought(line).replace(/\s+/g, ' ').trim()
  return plain.length > 110 ? `${plain.slice(0, 110)}…` : plain
}

/**
 * 태그 모아 보기 (옵시디언식): 본문의 #태그를 누르면 열린다.
 * 이 태그와 그 아래 태그(#연기론 → #연기론/스타니슬랍스키)가 붙은 글을 칸별로 모은다
 */
export function TagView({ tag }: { tag: string }) {
  const ws = useWs()
  const m = ws.model

  const groups = useMemo(() => {
    const has = (t: string | undefined) => !!t && hasTag(t, tag)
    const out: { title: string; rows: Row[] }[] = []
    const notes = m.fragments.filter((f) => f.kind === 'keyword' && has(f.body)).sort((a, b) => b.updatedAt - a.updatedAt)
    out.push({
      title: '개념 노트',
      rows: notes.map((f) => ({ key: f.id, icon: FileText, title: f.text, snippet: lineWith(f.body, tag), open: { kind: 'note', id: f.id } })),
    })
    const memos = m.fragments.filter((f) => f.kind === 'thought' && has(f.text)).sort((a, b) => b.createdAt - a.createdAt)
    out.push({
      title: '메모',
      rows: memos.map((f) => ({ key: f.id, icon: StickyNote, title: fragmentLabel(f, 40), snippet: f.createdBy.name, open: { kind: 'note', id: f.id } })),
    })
    out.push({
      title: '훈련 일지',
      rows: m.journals
        .filter((j) => has(j.body))
        .sort((a, b) => b.date.localeCompare(a.date))
        .map((j) => ({
          key: j.id,
          icon: NotebookPen,
          title: `${j.date.slice(5).replace('-', '.')} ${j.createdBy.uid === ws.user.uid ? '내' : j.createdBy.name} 일지`,
          snippet: lineWith(j.body, tag),
          open: { kind: 'journal', date: j.date, uid: j.createdBy.uid },
        })),
    })
    out.push({
      title: '피드백',
      rows: m.feedback
        .filter((x) => has(x.body))
        .map((x) => ({
          key: x.id,
          icon: MessageSquareText,
          title: `${x.createdBy.name} → ${x.to.name} · ${x.date.slice(5).replace('-', '.')}`,
          snippet: lineWith(x.body, tag),
          open: { kind: 'feedback', uid: x.to.uid },
        })),
    })
    out.push({
      title: '이야기거리',
      rows: m.posts
        .filter((p) => has(p.body))
        .map((p) => ({ key: p.id, icon: LayoutDashboard, title: `${POST_KINDS[p.kind].label} · ${p.title}`, snippet: lineWith(p.body, tag), open: { kind: 'board' } })),
    })
    out.push({
      title: '배우 페이지',
      rows: m.people
        .filter((p) => has(m.profileOf.get(p.uid)?.body))
        .map((p) => ({
          key: p.uid,
          icon: SquareUserRound,
          title: `${p.uid === ws.user.uid ? '내' : p.name} 배우 페이지`,
          snippet: lineWith(m.profileOf.get(p.uid)?.body ?? '', tag),
          open: { kind: 'actor', uid: p.uid },
        })),
    })
    if (m.manual && has(m.manual.body)) {
      out.push({ title: '스터디 매뉴얼', rows: [{ key: 'manual', icon: BookOpenText, title: '스터디 매뉴얼', snippet: lineWith(m.manual.body, tag), open: { kind: 'manual' } }] })
    }
    return out.filter((g) => g.rows.length > 0)
  }, [m, tag, ws.user.uid])

  // 바로 아래 태그와 위 태그
  const counts = useMemo(() => allTags(m), [m])
  const k = tagKey(tag)
  const below = [...counts.keys()].filter((t) => tagKey(t).startsWith(`${k}/`) && !tagKey(t).slice(k.length + 1).includes('/'))
  const parts = tag.split('/')
  const total = groups.reduce((n, g) => n + g.rows.length, 0)
  const noteIds = groups.flatMap((g) => (g.title === '개념 노트' || g.title === '메모' ? g.rows.map((r) => r.key) : []))

  return (
    <div className="thin-scroll h-full overflow-y-auto">
      <div className="reading px-6 pb-24 pt-6 md:px-12">
        {parts.length > 1 && (
          <div className="mb-2 flex flex-wrap items-center gap-1 text-[13px] text-ink-3">
            {parts.slice(0, -1).map((_, i) => {
              const up = parts.slice(0, i + 1).join('/')
              return (
                <button key={up} type="button" className="hover:text-ink" onClick={() => ws.open({ kind: 'tag', tag: up })}>
                  #{up} ›
                </button>
              )
            })}
          </div>
        )}
        <ViewHeader
          title={`#${tag}`}
          desc={total ? `이 태그${below.length ? '와 그 아래 태그' : ''}가 붙은 글이 ${total}개 있어요.` : '이 태그가 붙은 글이 아직 없어요.'}
        />
        <div className="mt-4 flex flex-wrap items-center gap-1.5">
          {below.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => ws.open({ kind: 'tag', tag: t })}
              className="flex items-center gap-0.5 rounded-md bg-accent-soft px-1.5 py-0.5 text-xs text-accent hover:brightness-95"
            >
              <Hash className="size-3" strokeWidth={2} aria-hidden />
              {t.slice(tag.length + 1)}
            </button>
          ))}
          {noteIds.length > 0 && (
            <Button
              size="sm"
              variant="ghost"
              className="ml-auto"
              onClick={() => {
                ws.setHighlight({ ids: new Set(noteIds), label: `#${tag}` })
                ws.open({ kind: 'graph' })
              }}
            >
              <Waypoints /> 그래프에서 보기
            </Button>
          )}
        </div>
        {groups.map((g) => (
          <section key={g.title} className="mt-7">
            <h2 className="mb-2 text-[13px] font-semibold text-ink-2">
              {g.title} <span className="font-normal text-ink-3">{g.rows.length}</span>
            </h2>
            <ul className="divide-y divide-line rounded-lg border border-line bg-raised">
              {g.rows.map((r) => (
                <li key={r.key}>
                  <button
                    type="button"
                    onClick={() => ws.open(r.open)}
                    data-preview={r.open.kind === 'note' ? r.open.id : undefined}
                    className="flex w-full items-start gap-2.5 px-3.5 py-2.5 text-left hover:bg-hover"
                  >
                    <r.icon className="mt-0.5 size-4 shrink-0 text-ink-2" strokeWidth={1.75} aria-hidden />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-ink">{r.title}</span>
                      {r.snippet && <span className="mt-0.5 block text-[13px] leading-relaxed text-ink-2">{r.snippet}</span>}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  )
}
