'use client'

import { WifiOff } from 'lucide-react'
import { useSyncExternalStore } from 'react'

const subscribe = (cb: () => void) => {
  window.addEventListener('online', cb)
  window.addEventListener('offline', cb)
  return () => {
    window.removeEventListener('online', cb)
    window.removeEventListener('offline', cb)
  }
}

/** 인터넷이 끊겼을 때만 보이는 한 줄. 팀 모드는 이 기기에 두었다가 다시 연결되면 올린다 */
export function OfflineNotice({ team }: { team: boolean }) {
  const online = useSyncExternalStore(subscribe, () => navigator.onLine, () => true)
  if (online) return null
  return (
    <div role="status" className="flex shrink-0 items-center gap-2 border-t border-[#e2c48a] bg-[#fbf3e2] px-3 py-1.5 text-xs text-ink">
      <WifiOff className="size-3.5 shrink-0" strokeWidth={1.75} aria-hidden />
      {team ? '인터넷이 끊겼어요. 쓰는 글은 이 기기에 두었다가 다시 연결되면 올라가요.' : '인터넷이 끊겼어요. 체험 모드는 이 브라우저에 그대로 저장돼요.'}
    </div>
  )
}
