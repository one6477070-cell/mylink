'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

export type SaveState = 'idle' | 'saving' | 'saved' | 'error'

/** 저장 상태를 한 줄로 */
export function saveStateText(s: SaveState, dirty: boolean): string {
  if (s === 'saving') return '저장하는 중…'
  if (s === 'error') return '저장하지 못했어요. 다시 시도해요'
  if (dirty) return '고치는 중'
  if (s === 'saved') return '저장했어요'
  return '자동으로 저장돼요'
}

/**
 * 쓰는 대로 저장하기 (옵시디언처럼). 글을 멈추고 잠시 뒤, 탭을 옮기거나 닫을 때, 창을 닫기 전에 저장한다.
 * 저장 버튼을 누르지 않고 다른 곳을 눌러도 글이 사라지지 않게 하려는 것.
 * - value: 지금 고치는 글, saved: 저장된 글, save: 저장 (성공하면 true)
 * - active가 false면 (읽는 중, 충돌 안내 중) 저절로 저장하지 않는다
 */
export function useAutosave({
  value,
  saved,
  save,
  active,
  delay = 1200,
}: {
  value: string
  saved: string
  save: (value: string) => Promise<boolean>
  active: boolean
  delay?: number
}) {
  const [state, setState] = useState<SaveState>('idle')
  const latest = useRef({ value, saved, save, active })
  useEffect(() => {
    latest.current = { value, saved, save, active }
  })
  // 같은 글을 두 번 보내지 않도록 마지막으로 보낸 글
  const sent = useRef<string | null>(null)

  const flush = useCallback(async () => {
    const l = latest.current
    if (l.value === l.saved || l.value === sent.current) return true
    sent.current = l.value
    setState('saving')
    const ok = await l.save(l.value)
    setState(ok ? 'saved' : 'error')
    if (!ok) sent.current = null
    return ok
  }, [])

  useEffect(() => {
    if (!active || value === saved) return
    const t = window.setTimeout(() => void flush(), delay)
    return () => window.clearTimeout(t)
  }, [active, value, saved, delay, flush])

  // 탭을 옮기거나 닫아서 화면이 사라질 때 남은 글을 저장한다
  useEffect(
    () => () => {
      const l = latest.current
      if (l.active && l.value !== l.saved && l.value !== sent.current) void l.save(l.value)
    },
    [],
  )

  // 창을 닫거나 새로고침하기 전: 저장을 시작하고, 아직 안 끝났으면 브라우저가 한 번 묻게 한다
  useEffect(() => {
    const onLeave = (e: BeforeUnloadEvent) => {
      const l = latest.current
      if (!l.active || l.value === l.saved) return
      void flush()
      e.preventDefault()
    }
    window.addEventListener('beforeunload', onLeave)
    return () => window.removeEventListener('beforeunload', onLeave)
  }, [flush])

  return { state, flush, dirty: value !== saved }
}
