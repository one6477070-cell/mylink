'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { useWs } from './context'
import { Dialog } from './dialog'

/**
 * 멤버: 스터디원 목록. 운영진(콘솔에서 spaces/{id}.admins에 넣은 사람)만 멤버를 뺄 수 있다.
 * 뺀 사람은 지도를 못 보지만, 쓴 기록은 남는다
 */
export function MembersDialog({ onClose }: { onClose: () => void }) {
  const ws = useWs()
  const admin = ws.model.isAdmin(ws.user.uid)
  const [confirm, setConfirm] = useState<string | null>(null)
  const members = [...ws.model.members].sort((a, b) => Number(ws.model.isAdmin(b.uid)) - Number(ws.model.isAdmin(a.uid)) || a.name.localeCompare(b.name, 'ko'))

  return (
    <Dialog title={`스터디원 ${members.length}명`} onClose={onClose}>
      <p className="text-[13px] leading-relaxed text-ink-2">
        {admin
          ? '운영진이라 멤버를 뺄 수 있어요. 뺀 사람은 지도를 볼 수 없게 되고, 쓴 기록은 남아요. 다시 들어오지 못하게 하려면 초대 코드도 바꿔 주세요.'
          : '멤버를 빼거나 매뉴얼을 잠그는 일은 운영진이 해요.'}
      </p>
      <ul className="mt-3 divide-y divide-line">
        {members.map((m) => {
          const me = m.uid === ws.user.uid
          return (
            <li key={m.uid} className="flex items-center gap-2 py-2">
              <span className="size-2 shrink-0 rounded-full" style={{ background: ws.model.colorOf(m.uid) }} />
              <button type="button" className="min-w-0 flex-1 truncate text-left text-sm text-ink hover:underline" onClick={() => { onClose(); ws.open({ kind: 'actor', uid: m.uid }) }}>
                {m.name}
                {me && <span className="text-ink-3"> (나)</span>}
              </button>
              {ws.model.isAdmin(m.uid) && <span className="rounded bg-accent-soft px-1.5 text-[11px] font-semibold text-accent">운영진</span>}
              {admin && !me && (confirm === m.uid ? (
                <>
                  <Button size="sm" variant="danger" onClick={() => void ws.run(() => ws.store.removeMember(ws.user, m.uid), `${m.name}님을 뺐어요`).then(() => setConfirm(null))}>
                    빼기
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setConfirm(null)}>
                    그만두기
                  </Button>
                </>
              ) : (
                <Button size="sm" variant="ghost" onClick={() => setConfirm(m.uid)}>
                  멤버에서 빼기
                </Button>
              ))}
            </li>
          )
        })}
      </ul>
    </Dialog>
  )
}
