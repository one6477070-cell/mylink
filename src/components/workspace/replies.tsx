'use client'

import { X } from 'lucide-react'
import { useState } from 'react'
import { REPLY_MAX } from '@/lib/entries'
import { formatWhen } from '@/lib/misc'
import type { ReplyTarget } from '@/lib/types'
import { cn } from '@/lib/utils'
import { PersonName } from './bits'
import { isNew, useWs } from './context'

/**
 * 한 줄 답글: "고마워요", "이건 무슨 뜻이에요?" 정도. 길어지면 스터디에서 직접 이야기하는 걸 전제로
 * 한 줄(200자)까지만. 고치지 않고, 쓴 사람만 지운다
 */
export function Replies({ target, targetId, className }: { target: ReplyTarget; targetId: string; className?: string }) {
  const ws = useWs()
  const list = ws.model.repliesOf.get(`${target}:${targetId}`) ?? []
  const [text, setText] = useState('')
  const [pending, setPending] = useState(false)
  const section = target === 'post' ? 'board' : 'feedback'

  const send = async () => {
    if (!text.trim() || pending) return
    setPending(true)
    const ok = await ws.run(() => ws.store.addReply(ws.user, target, targetId, text).then(() => undefined))
    setPending(false)
    if (ok) setText('')
  }

  return (
    <div className={cn('space-y-1.5', className)}>
      {list.length > 0 && (
        <ul className="space-y-1">
          {list.map((r) => (
            <li key={r.id} className="group flex items-start gap-1.5 text-[13px] leading-relaxed">
              <PersonName person={r.createdBy} className="shrink-0 text-ink-2" />
              <span className="min-w-0 flex-1 break-words text-ink">
                {r.body}
                <span className="ml-1.5 text-xs text-ink-3">{formatWhen(r.createdAt)}</span>
                {isNew(ws, section, r.createdBy, r.createdAt) && <span className="ml-1.5 rounded bg-accent-soft px-1 text-[11px] font-semibold text-accent">새</span>}
              </span>
              {r.createdBy.uid === ws.user.uid && (
                <button
                  type="button"
                  aria-label="답글 지우기"
                  title="답글 지우기"
                  onClick={() => void ws.run(() => ws.store.removeReply(ws.user, r.id), '답글을 지웠어요')}
                  className="shrink-0 rounded p-0.5 text-ink-3 opacity-60 hover:bg-hover hover:text-ink group-hover:opacity-100"
                >
                  <X className="size-3.5" strokeWidth={1.75} />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void send()
        }}
        className="flex items-center gap-1.5"
      >
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={REPLY_MAX}
          placeholder="한 줄 답글"
          aria-label="한 줄 답글"
          className="h-8 min-w-0 flex-1 rounded-md border border-line bg-surface px-2.5 text-[13px] text-ink outline-none placeholder:text-ink-3 focus:border-accent"
        />
        {text.trim() && (
          <button type="submit" disabled={pending} className="h-8 shrink-0 rounded-md px-2.5 text-[13px] font-semibold text-accent hover:bg-accent-soft">
            남기기
          </button>
        )}
      </form>
    </div>
  )
}
