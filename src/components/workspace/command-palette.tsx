'use client'

import { useMemo, useState } from 'react'
import { formatCombo } from '@/lib/hotkeys'
import { matchesQuery } from '@/lib/keyword'
import type { Settings } from '@/lib/settings'
import { cn } from '@/lib/utils'
import { hotkeyOf, type Command } from './commands'

/** 명령 찾기 (⌘P): 모든 동작을 이름으로 찾아 실행한다. 최근에 쓴 것이 위로, 줄마다 단축키 */
export function CommandPalette({
  commands,
  settings,
  onRun,
  onClose,
}: {
  commands: Command[]
  settings: Settings
  onRun: (id: string) => void
  onClose: () => void
}) {
  const [q, setQ] = useState('')
  const [index, setIndex] = useState(0)
  const query = q.trim()

  const rows = useMemo(() => {
    const usable = commands.filter((c) => !c.hidden && c.enabled !== false)
    if (query) return usable.filter((c) => matchesQuery(`${c.group} ${c.label}`, query))
    const recent = settings.recent.map((id) => usable.find((c) => c.id === id)).filter((c): c is Command => Boolean(c))
    return [...recent, ...usable.filter((c) => !settings.recent.includes(c.id))]
  }, [commands, settings.recent, query])
  const recentCount = query ? 0 : settings.recent.filter((id) => rows.some((r) => r.id === id)).length

  const current = Math.min(index, Math.max(rows.length - 1, 0))
  const choose = (i: number) => {
    const c = rows[i]
    if (!c) return
    onClose()
    onRun(c.id)
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-start bg-black/10 px-4 pt-[12vh]" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-label="명령 찾기" className="w-full max-w-xl overflow-hidden rounded-xl border border-line bg-raised shadow-[0_24px_64px_rgb(var(--shadow)/0.2)] md:ml-[18vw]">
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
          placeholder="할 일을 적어 보세요. 예: 새 노트, 어둡게, 고정"
          aria-label="명령 이름"
          className="h-12 w-full border-b border-line bg-transparent px-4 text-base text-ink outline-none placeholder:text-ink-3"
        />
        <ul className="thin-scroll max-h-[56vh] overflow-y-auto p-1.5" role="listbox" aria-label="명령">
          {rows.map((c, i) => {
            const key = hotkeyOf(c.id, settings)
            const heading = i === 0 && recentCount > 0 ? '최근에 쓴 명령' : i === recentCount && recentCount > 0 ? '모든 명령' : null
            return (
              <li key={c.id} role="option" aria-selected={i === current}>
                {heading && <p className="px-3 pb-1 pt-2 text-[11px] font-semibold text-ink-3">{heading}</p>}
                <button
                  type="button"
                  onPointerEnter={() => setIndex(i)}
                  onClick={() => choose(i)}
                  className={cn('flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-sm text-ink', i === current && 'bg-accent-soft')}
                >
                  <c.icon className="size-4 shrink-0 text-ink-2" strokeWidth={1.75} aria-hidden />
                  <span className="shrink-0 text-ink-3">{c.group}:</span>
                  <span className="min-w-0 flex-1 truncate">{c.label}</span>
                  {key && <kbd className="shrink-0 rounded border border-line bg-surface px-1.5 font-sans text-[11px] text-ink-2">{formatCombo(key)}</kbd>}
                </button>
              </li>
            )
          })}
          {rows.length === 0 && <li className="px-3 py-2 text-sm text-ink-3">맞는 명령이 없어요</li>}
        </ul>
        <p className="border-t border-line px-4 py-2 text-xs text-ink-3">↑↓ 고르기 · Enter 실행 · Esc 닫기 · 단축키는 화면 설정에서 바꿀 수 있어요</p>
      </div>
    </div>
  )
}
