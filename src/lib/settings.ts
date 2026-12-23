/**
 * 내 화면 설정: 로그인한 계정마다 따로 저장한다 (사용자 결정, 2026-12-11).
 * 어느 기기에서 들어와도 같은 설정으로 열린다. 다른 스터디원 화면은 바뀌지 않는다.
 * 팀 모드는 spaces/{spaceId}/settings/{uid}, 체험 모드는 이 브라우저(localStorage).
 * 사이드바 너비·열린 탭처럼 화면 크기에 달린 것은 기기마다 따로 둔다 (workspace/prefs.ts).
 */

/** 고를 수 있는 색 테마 (색 값은 globals.css의 data-palette). id를 더하거나 바꾸면 firestore.rules의 settings.theme도 같이 */
export const PALETTES = [
  { id: 'pine', label: '솔숲', dark: false },
  { id: 'paper', label: '흰 종이', dark: false },
  { id: 'mist', label: '새벽 안개', dark: false },
  { id: 'blossom', label: '벚꽃', dark: false },
  { id: 'lavender', label: '라벤더', dark: false },
  { id: 'script', label: '손때 묻은 대본', dark: false },
  { id: 'blackout', label: '암전', dark: true },
  { id: 'curtain', label: '붉은 막', dark: true },
  { id: 'nightsea', label: '밤바다', dark: true },
  { id: 'nightwood', label: '밤숲', dark: true },
] as const
export type PaletteId = (typeof PALETTES)[number]['id']
/** 기본 색의 밝게·어둡게·기기 따라, 또는 색 테마 하나 */
export type Theme = 'light' | 'dark' | 'system' | PaletteId
const THEMES: readonly Theme[] = ['light', 'dark', 'system', ...PALETTES.map((p) => p.id)]

export const paletteOf = (theme: Theme) => PALETTES.find((p) => p.id === theme)
export type FontSize = 'small' | 'normal' | 'large'
export type BodyFont = 'sans' | 'serif'
export type Home = 'last' | 'graph' | 'journal'
/** 휴대폰 아래 줄: 옆으로 밀어서 다 보기 / 몇 개만 두고 '더 보기' */
export type MobileStyle = 'scroll' | 'more'

export type Settings = {
  theme: Theme
  /** 노트·일지·매뉴얼 본문 글자 크기 */
  fontSize: FontSize
  /** 본문을 읽기 좋은 폭(한 줄 약 40자)으로 묶을지, 넓게 쓸지 */
  wide: boolean
  font: BodyFont
  /** 처음 열 화면: 지난번 그대로 / 그래프 / 오늘 내 일지 */
  home: Home
  /** 왼쪽 위에 고정한 노트 id (순서대로) */
  pinned: string[]
  /** 왼쪽 아이콘 줄: 순서와 숨긴 것 (아이콘 id) */
  ribbonOrder: string[]
  ribbonHidden: string[]
  /** 휴대폰 아래 줄: 방식, 순서와 숨긴 것 (칸 id) */
  mobileStyle: MobileStyle
  mobileOrder: string[]
  mobileHidden: string[]
  /** 단축키: 명령 id → 'Mod+Alt+N' 꼴. 빈 글자는 '쓰지 않음'. 없으면 기본값 */
  hotkeys: Record<string, string>
  /** 명령 찾기에서 최근에 쓴 명령 (맨 앞이 가장 최근) */
  recent: string[]
  /** 고칠 때 바로 보기(라이브 프리뷰). 끄면 마크다운 글자 그대로 고친다 */
  livePreview: boolean
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'system',
  fontSize: 'normal',
  wide: false,
  font: 'sans',
  home: 'last',
  pinned: [],
  ribbonOrder: [],
  ribbonHidden: [],
  mobileStyle: 'more',
  mobileOrder: [],
  mobileHidden: [],
  hotkeys: {},
  recent: [],
  livePreview: true,
}

export const PINNED_MAX = 30
const RECENT_MAX = 8

const strList = (v: unknown, max: number) =>
  Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && x.length <= 200))].slice(0, max) : []

/** 저장소에서 받은 값을 믿지 않고 모양을 맞춘다 */
export function normalizeSettings(raw: unknown): Settings {
  const v = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const pick = <T extends string>(x: unknown, allowed: readonly T[], fallback: T): T =>
    allowed.includes(x as T) ? (x as T) : fallback
  const hotkeys: Record<string, string> = {}
  if (v.hotkeys && typeof v.hotkeys === 'object') {
    for (const [k, s] of Object.entries(v.hotkeys as Record<string, unknown>).slice(0, 60)) {
      if (typeof s === 'string' && s.length <= 40 && k.length <= 40) hotkeys[k] = s
    }
  }
  return {
    theme: pick(v.theme, THEMES, DEFAULT_SETTINGS.theme),
    fontSize: pick(v.fontSize, ['small', 'normal', 'large'] as const, DEFAULT_SETTINGS.fontSize),
    wide: v.wide === true,
    font: pick(v.font, ['sans', 'serif'] as const, DEFAULT_SETTINGS.font),
    home: pick(v.home, ['last', 'graph', 'journal'] as const, DEFAULT_SETTINGS.home),
    pinned: strList(v.pinned, PINNED_MAX),
    ribbonOrder: strList(v.ribbonOrder, 30),
    ribbonHidden: strList(v.ribbonHidden, 30),
    mobileStyle: pick(v.mobileStyle, ['scroll', 'more'] as const, DEFAULT_SETTINGS.mobileStyle),
    mobileOrder: strList(v.mobileOrder, 30),
    mobileHidden: strList(v.mobileHidden, 30),
    hotkeys,
    recent: strList(v.recent, RECENT_MAX),
    livePreview: v.livePreview !== false,
  }
}

export function withRecent(s: Settings, id: string): Settings {
  return { ...s, recent: [id, ...s.recent.filter((x) => x !== id)].slice(0, RECENT_MAX) }
}

export const FONT_SIZE_PX: Record<FontSize, number> = { small: 14, normal: 15.5, large: 17.5 }
