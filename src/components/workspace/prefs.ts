'use client'

import { useCallback, useEffect, useState } from 'react'
import type { FontSize } from '@/lib/settings'
import type { GraphFilters, TabInput } from './context'

/**
 * 기기마다 다른 화면 상태: 이 브라우저에만 기억한다.
 * 사이드바 열림과 너비, 그래프 표시, 로컬 그래프 깊이, 열어 둔 탭(다시 열면 그대로),
 * '이 기기에서만' 다르게 쓰는 글자 크기.
 * 테마·글자 크기·고정 노트·단축키처럼 사람을 따라가는 설정은 계정에 저장한다 (lib/settings.ts)
 */
export type Prefs = {
  leftOpen: boolean
  rightOpen: boolean
  leftWidth: number
  rightWidth: number
  localDepth: 1 | 2
  localOpen: boolean
  filters: GraphFilters
  /** 열어 둔 탭과 보고 있던 탭 (그래프 탭은 늘 맨 앞이라 넣지 않는다) */
  tabs: TabInput[]
  activeTab: number
  /** 이 기기에서만 다른 글자 크기. null이면 계정 설정을 따른다 */
  deviceFontSize: FontSize | null
}

const KEY = 'yeongyeol-jido:ui:v1'

export const SIDEBAR_MIN = 200
export const SIDEBAR_MAX = 480

const DEFAULTS: Prefs = {
  leftOpen: true,
  rightOpen: true,
  leftWidth: 260,
  rightWidth: 300,
  localDepth: 1,
  localOpen: true,
  filters: { memos: true, journals: false, isolated: true, personColors: false, relationLabels: true },
  tabs: [],
  activeTab: -1,
  deviceFontSize: null,
}

function load(): Prefs {
  const narrow = window.matchMedia('(max-width: 767px)').matches
  const base = narrow ? { ...DEFAULTS, leftOpen: false, rightOpen: false } : DEFAULTS
  try {
    const raw = window.localStorage.getItem(KEY)
    if (!raw) return base
    const v = JSON.parse(raw) as Partial<Prefs>
    return {
      ...base,
      ...v,
      // 휴대폰에서는 늘 닫힌 채로 시작한다
      leftOpen: narrow ? false : (v.leftOpen ?? base.leftOpen),
      rightOpen: narrow ? false : (v.rightOpen ?? base.rightOpen),
      filters: { ...base.filters, ...v.filters },
      tabs: Array.isArray(v.tabs) ? v.tabs.filter((t) => t && typeof t === 'object' && typeof t.kind === 'string').slice(0, 20) : [],
      activeTab: typeof v.activeTab === 'number' ? v.activeTab : -1,
      deviceFontSize: v.deviceFontSize === 'small' || v.deviceFontSize === 'normal' || v.deviceFontSize === 'large' ? v.deviceFontSize : null,
    }
  } catch {
    return base
  }
}

export function usePrefs(): [Prefs, (patch: Partial<Prefs>) => void] {
  const [prefs, setPrefs] = useState<Prefs>(load)
  useEffect(() => {
    try {
      window.localStorage.setItem(KEY, JSON.stringify(prefs))
    } catch {
      // 저장 공간이 막혀도 화면은 그대로 쓴다
    }
  }, [prefs])
  const patch = useCallback((p: Partial<Prefs>) => setPrefs((old) => ({ ...old, ...p })), [])
  return [prefs, patch]
}
