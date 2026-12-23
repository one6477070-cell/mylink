'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { DEFAULT_SETTINGS, FONT_SIZE_PX, normalizeSettings, paletteOf, type FontSize, type Settings } from '@/lib/settings'
import type { MapStore } from '@/lib/store/types'
import type { Person } from '@/lib/types'

const cacheKey = (uid: string) => `yeongyeol-jido:settings-cache:${uid}`

function readCache(uid: string): Settings | null {
  try {
    const raw = window.localStorage.getItem(cacheKey(uid))
    return raw ? normalizeSettings(JSON.parse(raw)) : null
  } catch {
    return null
  }
}

function writeCache(uid: string, s: Settings) {
  try {
    window.localStorage.setItem(cacheKey(uid), JSON.stringify(s))
  } catch {
    // 저장 공간이 막혀도 설정은 계정에 남는다
  }
}

/**
 * 내 화면 설정 (계정별). 저장소에서 받아 오고, 바꾸면 바로 화면에 쓰고 저장소에 저장한다.
 * 받아 오기 전에 화면이 번쩍이지 않도록 이 브라우저에 마지막 값을 같이 기억해 둔다
 */
export function useAccountSettings(store: MapStore, user: Person) {
  const [settings, setSettings] = useState<Settings>(() => readCache(user.uid) ?? DEFAULT_SETTINGS)
  const [loaded, setLoaded] = useState(false)
  const current = useRef(settings)

  useEffect(() => {
    return store.watchSettings(user, (s) => {
      const next = s ?? current.current
      current.current = next
      setSettings(next)
      writeCache(user.uid, next)
      setLoaded(true)
    })
    // user 객체는 이름이 바뀌면 새로 오지만, 설정은 uid로만 따라간다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store, user.uid])

  const update = useCallback(
    (patch: Partial<Settings> | ((old: Settings) => Settings)) => {
      const next = normalizeSettings(typeof patch === 'function' ? patch(current.current) : { ...current.current, ...patch })
      current.current = next
      setSettings(next)
      writeCache(user.uid, next)
      store.saveSettings(user, next).catch(() => {
        // 저장에 실패해도 이 화면에서는 바뀐 채로 둔다 (다음에 바꿀 때 다시 저장된다)
      })
    },
    [store, user],
  )

  return { settings, loaded, update }
}

/** 시스템이 어둡게인지 */
function useSystemDark(): boolean {
  const [dark, setDark] = useState(() => window.matchMedia('(prefers-color-scheme: dark)').matches)
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const on = () => setDark(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return dark
}

const SERIF = '"Noto Serif KR", "Nanum Myeongjo", "AppleMyungjo", "Batang", serif'

/** 설정을 화면에 쓴다: <html data-theme data-palette>, 본문 글자 크기·글꼴·폭 (globals.css의 변수) */
export function useApplySettings(settings: Settings, deviceFontSize: FontSize | null) {
  const systemDark = useSystemDark()
  const palette = paletteOf(settings.theme)
  const dark = palette?.dark || settings.theme === 'dark' || (settings.theme === 'system' && systemDark)
  const size = FONT_SIZE_PX[deviceFontSize ?? settings.fontSize]
  useEffect(() => {
    const el = document.documentElement
    el.dataset.theme = dark ? 'dark' : 'light'
    if (palette) el.dataset.palette = palette.id
    // 휴대폰 상태 표시줄·주소창 색도 바탕색에 맞춘다
    const bar = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
    const barColor = bar?.content
    if (bar) bar.content = getComputedStyle(el).getPropertyValue('--app').trim()
    el.style.setProperty('--note-size', `${size}px`)
    el.style.setProperty('--note-font', settings.font === 'serif' ? SERIF : 'var(--font-sans)')
    el.style.setProperty('--reading-width', settings.wide ? '72rem' : '46rem')
    return () => {
      delete el.dataset.theme
      delete el.dataset.palette
      if (bar && barColor) bar.content = barColor
      el.style.removeProperty('--note-size')
      el.style.removeProperty('--note-font')
      el.style.removeProperty('--reading-width')
    }
  }, [dark, palette, size, settings.font, settings.wide])
  return dark
}
