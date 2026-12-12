/**
 * 단축키 글자: 'Mod+Alt+N' 꼴. Mod는 맥에서 ⌘, 그 밖에서 Ctrl.
 * 글자 키는 e.code로 읽는다 (맥에서 ⌥를 누르면 e.key가 특수 문자로 바뀌어서)
 */

export const isMac = () => typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)

const CODE_KEYS: Record<string, string> = {
  BracketLeft: '[',
  BracketRight: ']',
  Slash: '/',
  Backslash: '\\',
  Comma: ',',
  Period: '.',
  Semicolon: ';',
  Quote: "'",
  Minus: '-',
  Equal: '=',
  Backquote: '`',
}

function keyOf(e: KeyboardEvent): string | null {
  const c = e.code
  if (/^Key[A-Z]$/.test(c)) return c.slice(3)
  if (/^Digit[0-9]$/.test(c)) return c.slice(5)
  if (CODE_KEYS[c]) return CODE_KEYS[c]
  if (/^(Arrow(Up|Down|Left|Right)|F[0-9]{1,2}|Enter|Space|Tab|Backspace|Delete|Home|End|PageUp|PageDown)$/.test(c)) return c
  return null
}

/** 누른 키를 단축키 글자로. 수정 키만 눌렀거나 알 수 없는 키면 null */
export function comboFromEvent(e: KeyboardEvent): string | null {
  const key = keyOf(e)
  if (!key) return null
  const mac = isMac()
  const parts: string[] = []
  if (mac ? e.metaKey : e.ctrlKey) parts.push('Mod')
  if (mac && e.ctrlKey) parts.push('Ctrl')
  if (e.altKey) parts.push('Alt')
  if (e.shiftKey) parts.push('Shift')
  parts.push(key)
  return parts.join('+')
}

/** 수정 키 없이 쓰면 글 쓰기와 겹치므로, Mod·Alt·Ctrl 중 하나는 있어야 단축키로 받는다 */
export function isUsableCombo(combo: string): boolean {
  return /(^|\+)(Mod|Alt|Ctrl)\+/.test(combo)
}

const MAC_SYMBOL: Record<string, string> = { Mod: '⌘', Ctrl: '⌃', Alt: '⌥', Shift: '⇧' }
const PC_NAME: Record<string, string> = { Mod: 'Ctrl', Ctrl: 'Ctrl', Alt: 'Alt', Shift: 'Shift' }
const KEY_NAME: Record<string, string> = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Space: 'Space' }

/** 화면에 보일 이름: 맥은 ⌘⌥N, 그 밖은 Ctrl+Alt+N */
export function formatCombo(combo: string): string {
  if (!combo) return ''
  const mac = isMac()
  const parts = combo.split('+')
  const key = parts.pop() ?? ''
  const shown = KEY_NAME[key] ?? key
  if (mac) return parts.map((p) => MAC_SYMBOL[p] ?? p).join('') + shown
  return [...parts.map((p) => PC_NAME[p] ?? p), shown].join('+')
}

/**
 * 브라우저가 먼저 가져가서 웹에서는 받을 수 없거나, 받으면 브라우저 기능을 막는 키.
 * 설정에서 고를 때 안내한다
 */
export const RESERVED = new Set(['Mod+W', 'Mod+T', 'Mod+N', 'Mod+Shift+N', 'Mod+Shift+T', 'Mod+Q', 'Mod+L', 'Mod+R', 'Mod+C', 'Mod+V', 'Mod+X', 'Mod+Z', 'Mod+A', 'Mod+F', 'Mod+S', 'Mod+Shift+Z'])
