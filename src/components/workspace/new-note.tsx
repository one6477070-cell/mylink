'use client'

import { CalendarClock, FileText, Hash, StickyNote, UserRound, Users } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/input'
import { throwFragment } from '@/lib/store/actions'
import { cleanKeyword, KEYWORD_MAX, keywordKey, THOUGHT_MAX } from '@/lib/keyword'
import { formatWhen } from '@/lib/misc'
import { cn } from '@/lib/utils'
import { useWs } from './context'
import { Prop } from './note-view'

/** '연기 #유형/개념, 상태' → ['#연기', '#유형/개념', '#상태'] */
export function parseTags(raw: string): string[] {
  const out: string[] = []
  for (const part of raw.split(/[\s,]+/)) {
    const t = part.replace(/^#+/, '').trim()
    if (t && /[\p{L}_]/u.test(t) && !out.includes(`#${t}`)) out.push(`#${t}`)
  }
  return out
}

/**
 * 새 노트 쓰기 화면 (사용자 요청 2026-12-15): 옵시디언에서 새 노트를 만들면 바로 쓰는 창이 열리듯,
 * 누르자마자 노트 모양 그대로 열린다. 위에는 기본 틀(던진 사람·만든 때·고친 사람·태그)이 깔려 있다.
 * 개념 노트는 제목을 적고 Enter를 누르면 만들어지고 곧장 본문 고치기로 넘어간다.
 * 태그는 개념 노트는 본문 맨 위 #태그 줄(옵시디언 노트를 가져올 때와 같은 양식), 메모는 글 끝에 붙인다
 */
export function NewNoteView({ note }: { note: 'keyword' | 'thought' }) {
  const ws = useWs()
  const [kind, setKind] = useState(note)
  const [title, setTitle] = useState('')
  const [text, setText] = useState('')
  const [tags, setTags] = useState('')
  const [busy, setBusy] = useState(false)
  const [now] = useState(() => Date.now())

  const label = cleanKeyword(title)
  const existing = kind === 'keyword' && keywordKey(label) ? ws.model.byId.get(ws.model.idOf(label)) : undefined
  const tagLine = parseTags(tags).join(' ')
  // 메모는 글 첫머리가 그래프·탭 이름이 되므로 태그는 끝에 붙인다
  const memo = tagLine ? `${text.trim()}\n${tagLine}` : text.trim()
  const ok = kind === 'keyword' ? Boolean(keywordKey(label)) : Boolean(text.trim()) && memo.length <= THOUGHT_MAX

  const create = async () => {
    if (!ok || busy) return
    if (existing) {
      ws.open({ kind: 'note', id: existing.id })
      return
    }
    setBusy(true)
    let id = ''
    const done = await ws.run(
      async () => {
        if (kind === 'keyword') {
          id = await ws.store.addKeyword(ws.user, label, { asThrower: true })
          if (tagLine) await ws.store.updateBody(ws.user, id, `${tagLine}\n\n`)
        } else {
          id = await throwFragment(ws.store, ws.user, 'thought', memo)
        }
      },
      kind === 'keyword' ? '만들었어요' : '던졌어요',
    )
    setBusy(false)
    if (done) ws.open({ kind: 'note', id, edit: kind === 'keyword' })
  }

  return (
    <article className="thin-scroll h-full overflow-y-auto">
      <form
        className="reading px-6 pb-24 pt-6 md:px-12"
        aria-label={kind === 'keyword' ? '새 개념 노트' : '새 메모'}
        onSubmit={(e) => {
          e.preventDefault()
          void create()
        }}
      >
        <div className="flex items-center gap-2 text-[13px] text-ink-3">
          <div role="tablist" aria-label="노트 종류" className="flex rounded-lg border border-line p-0.5">
            {(
              [
                ['keyword', '개념 노트', FileText],
                ['thought', '메모', StickyNote],
              ] as const
            ).map(([v, name, Icon]) => (
              <button
                key={v}
                type="button"
                role="tab"
                aria-selected={kind === v}
                onClick={() => setKind(v)}
                className={cn('flex items-center gap-1 rounded-md px-2.5 py-0.5', kind === v ? 'bg-accent-soft font-semibold text-accent' : 'text-ink-2 hover:text-ink')}
              >
                <Icon className="size-3.5" strokeWidth={1.75} aria-hidden />
                {name}
              </button>
            ))}
          </div>
          <span className="flex-1" />
          <Button type="submit" size="sm" disabled={!ok || busy}>
            {existing ? '그 노트 열기' : kind === 'keyword' ? '만들기' : '던지기'}
          </Button>
        </div>

        {kind === 'keyword' ? (
          <input
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={KEYWORD_MAX}
            placeholder="제목 없음"
            aria-label="개념 이름 (노트 제목)"
            className="mt-3 w-full bg-transparent text-[28px] font-bold leading-tight text-ink outline-none placeholder:text-ink-3"
          />
        ) : (
          <h1 className="mt-3 text-[28px] font-bold leading-tight text-ink">메모</h1>
        )}
        {existing && <p className="mt-1 text-xs text-ink-2">같은 이름의 노트가 있어요. Enter를 누르면 그 노트를 열어요.</p>}

        {/* 기본 틀: 노트 화면의 속성과 같은 자리 */}
        <dl className="mt-5 space-y-1.5 border-b border-line pb-5 text-sm">
          <Prop icon={UserRound} label="던진 사람">나</Prop>
          <Prop icon={CalendarClock} label="만든 때">{formatWhen(now)}</Prop>
          {kind === 'keyword' && (
            <Prop icon={Users} label="고친 사람">
              <span className="text-ink-3">아직 없어요</span>
            </Prop>
          )}
          <Prop icon={Hash} label="태그">
            <input
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              placeholder="#연기  (띄어 쓰면 여러 개)"
              aria-label="태그"
              className="w-full bg-transparent text-accent outline-none placeholder:text-ink-3"
            />
          </Prop>
        </dl>

        {kind === 'keyword' ? (
          <p className="mt-6 rounded-lg border border-dashed border-line-strong px-4 py-6 text-sm text-ink-2">
            제목을 적고 Enter를 누르면 노트가 만들어지고, 바로 이어서 본문을 써요.
          </p>
        ) : (
          <div className="mt-6">
            <Textarea
              autoFocus
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                  e.preventDefault()
                  void create()
                }
              }}
              maxLength={THOUGHT_MAX}
              rows={6}
              placeholder="스치는 생각을 짧게. [[개념]]을 적으면 그 노트와 이어져요"
              aria-label="메모"
            />
            <p className="mt-1.5 text-xs text-ink-3">⌘Enter로 던지기 · 메모는 던진 뒤 고치지 않아요</p>
          </div>
        )}
      </form>
    </article>
  )
}
