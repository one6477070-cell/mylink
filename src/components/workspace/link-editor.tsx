'use client'

import dynamic from 'next/dynamic'
import { useWs } from './context'
import { SourceEditor, type EditorProps } from './source-editor'

// 바로 보기 편집기(CodeMirror)는 글을 고칠 때만 불러온다
const LiveEditor = dynamic(() => import('./live-editor'), {
  ssr: false,
  loading: () => <div className="min-h-[50vh]" aria-busy="true" />,
})

/**
 * 본문 편집 상자. 화면 설정의 '고칠 때'에 따라
 * 바로 보기(라이브 프리뷰, 기본) 또는 마크다운 글자 그대로 고친다.
 * 둘 다 [[ 노트 고르기, #태그 고르기, / 명령 메뉴, 휴대폰 도구 줄을 쓴다.
 * 작은 상자(피드백·카드)는 늘 글자 그대로.
 */
export function LinkEditor(props: EditorProps) {
  const ws = useWs()
  if (ws.settings.livePreview && !props.compact) return <LiveEditor {...props} />
  return <SourceEditor {...props} />
}
