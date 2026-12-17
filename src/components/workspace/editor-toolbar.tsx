'use client'

import { Bold, ChevronDown, Hash, Heading, Highlighter, Link2, List, ListChecks, Slash } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { nextHeading, type EditorApi } from './editor-commands'

/**
 * 휴대폰 도구 줄: 글을 고칠 때 자판 바로 위에 붙는다.
 * 굵게·형광펜·목록·체크·제목·[[ ]]·#·/ 를 한 번에 넣는다.
 * 넓은 화면에서는 보이지 않는다 (⌘B 같은 단축키와 / 메뉴로 충분하다).
 */
export function EditorToolbar({ api, visible }: { api: EditorApi; visible: boolean }) {
  const [inset, setInset] = useState(0)

  useEffect(() => {
    const vv = window.visualViewport
    if (!vv || !visible) return
    const place = () => setInset(Math.max(0, window.innerHeight - (vv.offsetTop + vv.height)))
    place()
    vv.addEventListener('resize', place)
    vv.addEventListener('scroll', place)
    return () => {
      vv.removeEventListener('resize', place)
      vv.removeEventListener('scroll', place)
    }
  }, [visible])

  if (!visible) return null

  const tools: { label: string; icon: ReactNode; run: () => void }[] = [
    { label: '굵게', icon: <Bold />, run: () => api.wrap('**', '**') },
    { label: '형광펜', icon: <Highlighter />, run: () => api.wrap('==', '==') },
    { label: '제목', icon: <Heading />, run: () => api.linePrefix(nextHeading) },
    { label: '목록', icon: <List />, run: () => api.linePrefix('- ') },
    { label: '체크 목록', icon: <ListChecks />, run: () => api.linePrefix('- [ ] ') },
    { label: '노트 링크', icon: <Link2 />, run: () => api.insert('[[') },
    { label: '태그', icon: <Hash />, run: () => api.insert(' #') },
    { label: '명령', icon: <Slash />, run: () => api.insert(' /') },
  ]

  return (
    <div
      role="toolbar"
      aria-label="글 꾸미기"
      style={{ bottom: inset }}
      className="editor-toolbar fixed inset-x-0 z-40 flex items-center gap-0.5 overflow-x-auto border-t border-line bg-raised px-1.5 py-1 md:hidden"
    >
      {tools.map((t) => (
        <button
          key={t.label}
          type="button"
          aria-label={t.label}
          title={t.label}
          // 누르는 순간 글 상자가 포커스를 잃지 않게 (자판이 내려가지 않게)
          onPointerDown={(e) => e.preventDefault()}
          onClick={t.run}
          className="grid size-10 shrink-0 place-items-center rounded-md text-ink-2 hover:bg-hover [&_svg]:size-[18px] [&_svg]:stroke-[1.75]"
        >
          {t.icon}
        </button>
      ))}
      <button
        type="button"
        aria-label="자판 내리기"
        title="자판 내리기"
        onPointerDown={(e) => e.preventDefault()}
        onClick={api.blur}
        className="ml-auto grid size-10 shrink-0 place-items-center rounded-md text-ink-2 hover:bg-hover [&_svg]:size-[18px] [&_svg]:stroke-[1.75]"
      >
        <ChevronDown />
      </button>
    </div>
  )
}

/** 휴대폰 크기(767px 이하)인지 */
export function useIsPhone() {
  const [phone, setPhone] = useState(false)
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)')
    const on = () => setPhone(mq.matches)
    on()
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return phone
}
