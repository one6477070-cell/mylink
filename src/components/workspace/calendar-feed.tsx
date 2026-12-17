'use client'

import { CalendarSync, Check, Copy, ExternalLink, RefreshCw, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { useWs } from './context'

/**
 * 구글 캘린더에 넣기 (사용자 결정 2026-12-13: 구독 주소, 한쪽 방향).
 * 열면 주소를 준비하고 구독용 사본을 새로 쓴다 (src/lib/ical.ts, /api/calendar/[key]).
 */
export function CalendarFeedPanel({ onClose }: { onClose: () => void }) {
  const ws = useWs()
  const admin = ws.model.isAdmin(ws.user.uid)
  const [key, setKey] = useState<string | null | undefined>(undefined)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)

  useEffect(() => {
    let live = true
    ws.store
      .calendarFeed(ws.user)
      .then((k) => live && setKey(k))
      .catch(() => live && setError('주소를 준비하지 못했어요. 잠시 뒤 다시 열어 주세요.'))
    return () => {
      live = false
    }
  }, [ws.store, ws.user])

  const url = key ? `${window.location.origin}/api/calendar/${key}.ics` : ''
  const webcal = url.replace(/^https?:/, 'webcal:')
  const google = `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}`

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      ws.say('복사하지 못했어요. 주소를 길게 눌러 직접 복사해 주세요.', 'error')
    }
  }

  const reset = async () => {
    setConfirmReset(false)
    try {
      setKey(await ws.store.resetCalendarFeed(ws.user))
      ws.say('주소를 새로 만들었어요. 예전 주소로 구독한 캘린더는 더 이상 바뀌지 않아요.')
    } catch {
      ws.say('주소를 새로 만들지 못했어요.', 'error')
    }
  }

  return (
    <section aria-label="구글 캘린더에 넣기" className="mt-4 max-w-2xl rounded-xl border border-line bg-raised p-4 text-sm">
      <div className="flex items-start gap-2">
        <CalendarSync className="mt-0.5 size-4 shrink-0 text-ink-2" strokeWidth={1.75} />
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold text-ink">구글 캘린더에 넣기</h2>
          <p className="mt-1 text-ink-2">
            이 주소를 구글 캘린더에 한 번 넣으면 스터디 일정이 내 캘린더에 저절로 떠요. 여기서 고친 일정은 구글이 주소를 다시 읽을 때 따라가요(보통 몇 시간, 길면 하루). 구글에서 고친 건 여기로 돌아오지 않아요.
          </p>
        </div>
        <button type="button" onClick={onClose} aria-label="닫기" className="rounded-md p-1 text-ink-3 hover:bg-surface hover:text-ink">
          <X className="size-4" strokeWidth={1.75} />
        </button>
      </div>

      <div className="mt-3 pl-6">
        {error ? (
          <p className="text-danger">{error}</p>
        ) : key === undefined ? (
          <p className="text-ink-3">주소를 준비하고 있어요…</p>
        ) : key === null ? (
          <p className="text-ink-2">구글 캘린더 구독은 스터디 지도(구글 로그인)에서만 쓸 수 있어요. 체험 지도의 일정은 이 브라우저에만 있어서 내보낼 주소가 없어요.</p>
        ) : (
          <>
            <div className="flex gap-2">
              <input
                readOnly
                value={url}
                aria-label="구독 주소"
                onFocus={(e) => e.currentTarget.select()}
                className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-surface px-2.5 font-mono text-xs text-ink-2"
              />
              <Button type="button" variant="outline" size="sm" onClick={copy}>
                {copied ? <Check className="size-4" strokeWidth={1.75} /> : <Copy className="size-4" strokeWidth={1.75} />}
                {copied ? '복사했어요' : '주소 복사'}
              </Button>
            </div>
            <ol className="mt-3 list-decimal space-y-1.5 pl-4 text-ink-2">
              <li>
                컴퓨터에서{' '}
                <a href={google} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 font-semibold text-accent hover:underline">
                  구글 캘린더에서 열기
                  <ExternalLink className="size-3.5" strokeWidth={1.75} />
                </a>
                를 누르고 &lsquo;추가&rsquo;를 눌러요. 안 되면 구글 캘린더 왼쪽 &lsquo;다른 캘린더 +&rsquo; → &lsquo;URL로 추가&rsquo;에 주소를 붙여 넣어요.
              </li>
              <li>휴대폰 구글 캘린더 앱에는 컴퓨터에서 넣고 나면 저절로 보여요. (앱에서는 주소로 바로 넣을 수 없어요)</li>
              <li>
                아이폰 기본 캘린더를 쓰면{' '}
                <a href={webcal} className="font-semibold text-accent hover:underline">
                  아이폰 캘린더에 넣기
                </a>
                를 눌러 구독해요.
              </li>
            </ol>
            <p className="mt-3 text-xs text-ink-3">주소를 아는 사람은 로그인 없이 일정을 볼 수 있어요. 스터디원끼리만 나눠 주세요.</p>
            {admin && (
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                {confirmReset ? (
                  <>
                    <span className="text-ink-2">예전 주소로 구독한 사람은 모두 다시 넣어야 해요.</span>
                    <Button type="button" variant="outline" size="sm" onClick={reset}>
                      새로 만들기
                    </Button>
                    <Button type="button" variant="ghost" size="sm" onClick={() => setConfirmReset(false)}>
                      그만두기
                    </Button>
                  </>
                ) : (
                  <button type="button" onClick={() => setConfirmReset(true)} className="inline-flex items-center gap-1 text-ink-3 hover:text-ink">
                    <RefreshCw className="size-3.5" strokeWidth={1.75} />
                    주소가 밖으로 퍼졌다면 새로 만들기 (운영진)
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </section>
  )
}
