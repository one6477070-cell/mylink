'use client'

import type { LucideIcon } from 'lucide-react'
import type { Settings } from '@/lib/settings'

/**
 * 명령: 명령 찾기(⌘P)와 단축키가 같은 목록을 쓴다.
 * 옵시디언의 Command palette처럼 모든 동작을 이름으로 찾아 실행하고, 줄마다 단축키를 보여 준다
 */
export type Command = {
  id: string
  label: string
  group: string
  icon: LucideIcon
  run: () => void
  /** 지금은 쓸 수 없으면 false (예: 노트를 열지 않았을 때 '고정') */
  enabled?: boolean
  /** 명령 찾기 목록에 넣지 않는다 (명령 찾기 자신) */
  hidden?: boolean
}

/**
 * 기본 단축키. 브라우저가 먼저 가져가는 키(⌘W ⌘T ⌘N 등)는 피했다.
 * 설정 → 단축키에서 바꾸거나 지울 수 있다 (계정에 저장)
 */
export const DEFAULT_HOTKEYS: Record<string, string> = {
  find: 'Mod+O',
  palette: 'Mod+P',
  shortcuts: 'Mod+/',
  'new-note': 'Mod+Alt+N',
  today: 'Mod+Alt+T',
  graph: 'Mod+Alt+G',
  back: 'Mod+[',
  forward: 'Mod+]',
  'toggle-left': 'Mod+Alt+[',
  'toggle-right': 'Mod+Alt+]',
}

export function hotkeyOf(id: string, settings: Settings): string {
  return settings.hotkeys[id] ?? DEFAULT_HOTKEYS[id] ?? ''
}

/** 단축키 → 명령 id (설정에서 바꾼 것을 먼저) */
export function hotkeyMap(commands: Command[], settings: Settings): Map<string, string> {
  const map = new Map<string, string>()
  for (const c of commands) {
    const k = hotkeyOf(c.id, settings)
    if (k && !map.has(k)) map.set(k, c.id)
  }
  return map
}
