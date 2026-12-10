'use client'

import { useCallback, useEffect, useState } from 'react'
import type { GraphFilters } from './context'

/**
 * 보는 사람마다 다른 화면 설정: 이 브라우저에만 기억한다 (저장소에는 넣지 않는다).
 * 사이드바 열림과 너비, 그래프 표시, 로컬 그래프 깊이
 */
export type Prefs = {
  leftOpen: boolean
  rightOpen: boolean
  leftWidth: number
  rightWidth: number
  localDepth: 1 | 2
  localOpen: boolean
  filters: GraphFilters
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
