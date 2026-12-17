'use client'

import { BookOpenText, NotebookPen, SquareUserRound, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { todayKey } from '@/lib/dates'
import { NAME_MAX } from '@/lib/entries'
import { useWs, type TabInput } from './context'
import { Dialog } from './dialog'

const key = (uid: string) => `yeongyeol-jido:welcomed:v1:${uid}`

/** 첫걸음 안내를 이 브라우저에서 이미 봤는지 */
export function isWelcomed(uid: string): boolean {
  try {
    return window.localStorage.getItem(key(uid)) === '1'
  } catch {
    return true
  }
}

function setWelcomed(uid: string) {
  try {
    window.localStorage.setItem(key(uid), '1')
  } catch {
    // 저장 공간이 막히면 다음에 한 번 더 보일 뿐
  }
}

/** 스터디에서 쓸 이름 입력. 바꾸면 예전 기록에도 새 이름으로 보인다 */
function NameField({ onSaved }: { onSaved?: () => void }) {
  const ws = useWs()
  const [name, setName] = useState(ws.user.name)
  const changed = name.trim() && name.trim() !== ws.user.name
  const save = async () => {
    if (!changed) {
      onSaved?.()
      return
    }
    const ok = await ws.run(() => ws.store.renameMe(ws.user, name), '이름을 바꿨어요')
    if (ok) onSaved?.()
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
      className="flex gap-2"
    >
      <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={NAME_MAX} aria-label="스터디에서 쓸 이름" autoFocus />
      <Button type="submit" disabled={!name.trim()}>
        {changed ? '이 이름으로' : '좋아요'}
      </Button>
    </form>
  )
}

/** 계정 메뉴의 '이름 바꾸기' */
export function NameDialog({ onClose }: { onClose: () => void }) {
  return (
    <Dialog title="이름 바꾸기" onClose={onClose}>
      <p className="mb-3 text-[13px] leading-relaxed text-ink-2">스터디원에게 보일 이름이에요. 바꾸면 지금까지 쓴 기록에도 새 이름으로 보여요.</p>
      <NameField onSaved={onClose} />
    </Dialog>
  )
}

/** 처음 들어온 사람에게: 이름 정하기 → 무엇부터 하면 되는지 */
export function WelcomeDialog({ onClose }: { onClose: () => void }) {
  const ws = useWs()
  const [step, setStep] = useState<'name' | 'next'>('name')
  const done = () => {
    setWelcomed(ws.user.uid)
    onClose()
  }
  const go = (t: TabInput) => {
    done()
    ws.open(t)
  }
  return (
    <Dialog title="스터디 지도에 어서 오세요" onClose={done}>
      {step === 'name' ? (
        <>
          <p className="text-sm font-semibold text-ink">1. 스터디에서 쓸 이름</p>
          <p className="mb-3 mt-1 text-[13px] leading-relaxed text-ink-2">구글 이름이 그대로 들어가 있어요. 스터디에서 부르는 이름으로 바꿔도 돼요. 나중에 계정 메뉴에서 다시 바꿀 수 있어요.</p>
          <NameField onSaved={() => setStep('next')} />
        </>
      ) : (
        <>
          <p className="text-sm font-semibold text-ink">2. 무엇부터 해 볼까요</p>
          <ul className="mt-3 space-y-2">
            <Next icon={SquareUserRound} title="내 배우 페이지 쓰기" desc="어떤 배우인지, 요즘 붙잡고 있는 것을 자유롭게" onClick={() => go({ kind: 'actor', uid: ws.user.uid })} />
            <Next icon={BookOpenText} title="스터디 매뉴얼 읽기" desc="진행 순서와 피드백 주는 법" onClick={() => go({ kind: 'manual' })} />
            <Next icon={NotebookPen} title="오늘 훈련 일지 쓰기" desc="[[개념]]을 적으면 그 노트와 이어져요" onClick={() => go({ kind: 'journal', date: todayKey(), uid: ws.user.uid })} />
          </ul>
          <div className="mt-4 flex justify-end">
            <Button variant="ghost" onClick={done}>
              그래프부터 둘러볼게요
            </Button>
          </div>
        </>
      )}
    </Dialog>
  )
}

function Next({ icon: Icon, title, desc, onClick }: { icon: LucideIcon; title: string; desc: string; onClick: () => void }) {
  return (
    <li>
      <button type="button" onClick={onClick} className="flex w-full items-center gap-3 rounded-lg border border-line px-3 py-2.5 text-left hover:border-accent/40 hover:bg-hover">
        <Icon className="size-5 shrink-0 text-ink-2" strokeWidth={1.75} aria-hidden />
        <span>
          <span className="block text-sm font-semibold text-ink">{title}</span>
          <span className="block text-[13px] text-ink-2">{desc}</span>
        </span>
      </button>
    </li>
  )
}
