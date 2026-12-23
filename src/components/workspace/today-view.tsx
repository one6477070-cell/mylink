'use client'

import { Bell, BookOpenText, ChevronRight, LayoutDashboard, MessageSquareText, NotebookPen, Palette, Share, Smartphone, StickyNote, X } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { addDays, journalId, todayKey } from '@/lib/dates'
import { byTime } from '@/lib/events'
import { displayThought } from '@/lib/keyword'
import { APP_UPDATES } from '@/lib/updates'
import { cn } from '@/lib/utils'
import { TodayFeedback } from './today-feedback'
import { useWs } from './context'
import { EventRow, WeekList, dayLabel } from './week-list'

/**
 * 오늘 (휴대폰 첫 화면, 사용자 결정 2026-12-15): 훈련 전·중·뒤에 볼 것만 한 장에.
 * 오늘 일정과 그날 훈련, 내 일지, 나에게 온 새 피드백, 매뉴얼 바뀐 곳, 새 이야기거리, 이번 주 일정
 */
export function TodayView() {
  const ws = useWs()
  const today = todayKey()
  const events = ws.model.events.filter((e) => e.date === today).sort(byTime)
  const next = events.length ? null : ws.model.events.filter((e) => e.date > today).sort(byTime)[0]
  const daysLeft = next ? Math.round((new Date(`${next.date}T12:00`).getTime() - new Date(`${today}T12:00`).getTime()) / 86_400_000) : 0
  const mine = ws.model.journalById.get(journalId(today, ws.user.uid))
  const news = ws.news
  const manual = news.find((n) => n.section === 'manual')
  const update = news.some((n) => n.section === 'updates') ? APP_UPDATES.at(-1) : undefined
  const feedback = ws.model.feedback
    .filter((f) => f.to.uid === ws.user.uid && f.createdBy.uid !== ws.user.uid && f.createdAt > ws.since.feedback)
    .sort((a, b) => b.createdAt - a.createdAt)
  const posts = news.filter((n) => n.section === 'board').length

  return (
    <div className="thin-scroll h-full overflow-y-auto">
      <div className="max-w-xl space-y-6 px-4 pb-24 pt-5">
        <header>
          <p className="text-sm text-ink-2">{dayLabel(today).replace(' · 오늘', '')}</p>
          <h1 className="text-2xl font-bold tracking-tight text-ink">오늘</h1>
        </header>

        {ws.narrow && <InstallHint />}

        <Section title="오늘 일정">
          {events.length > 0 ? (
            <div className="space-y-2">
              {events.map((e) => (
                <EventRow key={e.id} e={e} />
              ))}
            </div>
          ) : next ? (
            <div className="space-y-2">
              <p className="text-sm text-ink-2">오늘은 일정이 없어요. 다음 일정까지 {daysLeft}일 남았어요.</p>
              <EventRow e={next} compact />
            </div>
          ) : (
            <p className="text-sm text-ink-2">잡힌 일정이 없어요.</p>
          )}
        </Section>

        <div className="grid grid-cols-2 gap-2">
          <Quick icon={NotebookPen} label={mine ? '일지 이어 쓰기' : '일지 쓰기'} onClick={() => ws.open({ kind: 'journal', date: today, uid: ws.user.uid })} primary={!mine} />
          <Quick icon={StickyNote} label="메모 던지기" onClick={() => ws.newNote('thought')} />
        </div>

        {/* 피드백은 그날 훈련 직후에 쓰는 '오늘의 피드백' (사용자 요청 2026-12-15). 보관함은 읽고 댓글 다는 곳 */}
        <Section title="오늘의 피드백">
          <TodayFeedback />
        </Section>

        {(update || manual || feedback.length > 0 || posts > 0) && (
          <Section title="읽을 것">
            <div className="space-y-2">
              {update && (
                <Card icon={Palette} onClick={() => ws.openSettings('view')}>
                  <span className="font-semibold text-ink">{update.title}</span>
                  <span className="block text-[13px] text-ink-2">{update.hint}</span>
                </Card>
              )}
              {manual && (
                <Card icon={BookOpenText} onClick={() => ws.open({ kind: 'manual', jump: Date.now() })}>
                  <span className="font-semibold text-ink">매뉴얼이 바뀌었어요</span>
                  <span className="block text-[13px] text-ink-2">
                    {manual.who.name}님 · {manual.title} · 바뀐 곳 읽기
                  </span>
                </Card>
              )}
              {feedback.length > 0 && (
                <Card icon={MessageSquareText} onClick={() => ws.open({ kind: 'feedback', uid: ws.user.uid })}>
                  <span className="font-semibold text-ink">나에게 온 피드백 {feedback.length}개</span>
                  <span className="block truncate text-[13px] text-ink-2">
                    {feedback[0].createdBy.name}님: {displayThought(feedback[0].body).slice(0, 60)}
                  </span>
                </Card>
              )}
              {posts > 0 && (
                <Card icon={LayoutDashboard} onClick={() => ws.open({ kind: 'board' })}>
                  <span className="font-semibold text-ink">새 이야기거리 {posts}개</span>
                </Card>
              )}
            </div>
          </Section>
        )}

        {news.length > 0 && (
          <button type="button" onClick={() => ws.open({ kind: 'activity' })} className="flex w-full items-center gap-2 rounded-lg border border-line bg-raised px-3.5 py-3 text-left text-sm">
            <Bell className="size-4 text-ink-2" strokeWidth={1.75} aria-hidden />
            <span className="flex-1 text-ink">새 소식 {news.length}개</span>
            <ChevronRight className="size-4 text-ink-3" strokeWidth={1.75} aria-hidden />
          </button>
        )}

        <Section title="이번 주">
          <WeekList from={addDays(today, 1)} days={7} />
        </Section>
      </div>
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 text-[13px] font-semibold text-ink-2">{title}</h2>
      {children}
    </section>
  )
}

function Quick({ icon: Icon, label, onClick, primary = false }: { icon: typeof Bell; label: string; onClick: () => void; primary?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex flex-col items-center gap-1.5 rounded-xl border px-2 py-3 text-[13px]',
        primary ? 'border-accent bg-accent text-on-accent' : 'border-line bg-raised text-ink',
      )}
    >
      <Icon className="size-5" strokeWidth={1.75} aria-hidden />
      {label}
    </button>
  )
}

function Card({ icon: Icon, onClick, children }: { icon: typeof Bell; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="flex w-full items-center gap-3 rounded-lg border border-line bg-raised px-3.5 py-3 text-left text-sm">
      <Icon className="size-5 shrink-0 text-accent" strokeWidth={1.75} aria-hidden />
      <span className="min-w-0 flex-1">{children}</span>
      <ChevronRight className="size-4 shrink-0 text-ink-3" strokeWidth={1.75} aria-hidden />
    </button>
  )
}

type InstallEvent = Event & { prompt: () => Promise<void> }
const HINT_KEY = 'yeongyeol-jido:install-hint:v1'

/** 홈 화면에 추가 안내 (한 번 닫으면 이 기기에서는 다시 안 띄운다) */
function InstallHint() {
  const ws = useWs()
  const [show, setShow] = useState(() => {
    try {
      const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
      return !standalone && window.localStorage.getItem(HINT_KEY) !== 'done'
    } catch {
      return false
    }
  })
  const [install, setInstall] = useState<InstallEvent | null>(null)
  useEffect(() => {
    const on = (e: Event) => {
      e.preventDefault()
      setInstall(e as InstallEvent)
    }
    window.addEventListener('beforeinstallprompt', on)
    return () => window.removeEventListener('beforeinstallprompt', on)
  }, [])
  if (!show) return null
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent)
  const close = () => {
    try {
      window.localStorage.setItem(HINT_KEY, 'done')
    } catch {
      // 기억하지 못해도 이번엔 닫는다
    }
    setShow(false)
  }
  return (
    <div className="rounded-xl border border-line bg-raised p-3.5 text-sm">
      <div className="flex items-start gap-2">
        <Smartphone className="mt-0.5 size-4 shrink-0 text-ink-2" strokeWidth={1.75} aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-ink">홈 화면에 추가하면 앱처럼 열려요</p>
          <p className="mt-1 text-[13px] text-ink-2">
            {ios ? (
              <>
                사파리 아래쪽 <Share className="inline size-3.5 align-[-2px]" strokeWidth={1.75} aria-label="공유" /> 공유 → &lsquo;홈 화면에 추가&rsquo;를 눌러요. 휴대폰 알림도 홈 화면 앱에서만 받을 수 있어요.
              </>
            ) : (
              <>크롬 오른쪽 위 ⋮ → &lsquo;홈 화면에 추가&rsquo;(또는 &lsquo;앱 설치&rsquo;)를 눌러요.</>
            )}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {install && (
              <Button
                size="sm"
                onClick={() => {
                  void install.prompt()
                  close()
                }}
              >
                지금 설치하기
              </Button>
            )}
            {ws.store.pushReady && (
              <Button size="sm" variant="outline" onClick={() => ws.openSettings('push')}>
                알림 켜기
              </Button>
            )}
          </div>
        </div>
        <button type="button" onClick={close} aria-label="안내 닫기" className="rounded-md p-1 text-ink-3 hover:text-ink">
          <X className="size-4" strokeWidth={1.75} />
        </button>
      </div>
    </div>
  )
}
