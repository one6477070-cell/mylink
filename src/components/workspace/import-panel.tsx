'use client'

import { FolderInput } from 'lucide-react'
import { useRef, useState } from 'react'
import { importMarkdown } from '@/lib/store/actions'
import { useWs } from './context'

/**
 * 옵시디언 노트 가져오기: .md 파일(또는 폴더)을 고르면 파일 이름이 개념, 내용이 본문이 된다.
 * 이미 있는 개념은 본문이 비어 있을 때만 채운다.
 */
export function ImportPanel({ onDone }: { onDone: () => void }) {
  const ws = useWs()
  const files = useRef<HTMLInputElement>(null)
  const folder = useRef<HTMLInputElement>(null)
  const [progress, setProgress] = useState<string | null>(null)

  const start = async (list: FileList | null) => {
    const picked = [...(list ?? [])].filter((f) => /\.md$/i.test(f.name) && !f.webkitRelativePath.split('/').some((p) => p.startsWith('.')))
    if (picked.length === 0) {
      ws.say('가져올 .md 파일이 없어요', 'error')
      return
    }
    if (picked.length > 300) {
      ws.say('한 번에 300개까지 가져올 수 있어요. 폴더를 나눠서 골라 주세요', 'error')
      return
    }
    const read = await Promise.all(picked.map(async (f) => ({ name: f.name, text: await f.text() })))
    setProgress(`0 / ${read.length}`)
    await ws.run(async () => {
      const r = await importMarkdown(
        ws.store,
        ws.user,
        read,
        (id) => {
          const f = ws.model.byId.get(id)
          return f ? f.body : null
        },
        (n) => setProgress(`${n} / ${read.length}`),
      )
      ws.say(`가져왔어요: 새 노트 ${r.created}개${r.filled ? `, 본문 채움 ${r.filled}개` : ''}${r.skipped ? `, 건너뜀 ${r.skipped}개` : ''}`)
    })
    setProgress(null)
    onDone()
  }

  return (
    <div>
      <p className="flex items-center gap-1.5 font-semibold text-ink">
        <FolderInput className="size-4 text-ink-2" strokeWidth={1.75} aria-hidden />
        옵시디언 노트 가져오기
      </p>
      <p className="mt-1 leading-relaxed text-ink-2">
        파일 이름이 개념 이름, 내용이 본문이 돼요. [[링크]]와 #태그도 그대로 살아요.
      </p>
      {progress ? (
        <p className="mt-2 text-ink" role="status">
          가져오는 중 {progress}
        </p>
      ) : (
        <div className="mt-2 flex gap-1.5">
          <button type="button" onClick={() => files.current?.click()} className="rounded-md border border-line px-2.5 py-1.5 text-ink hover:bg-hover">
            .md 파일 고르기
          </button>
          <button type="button" onClick={() => folder.current?.click()} className="rounded-md border border-line px-2.5 py-1.5 text-ink hover:bg-hover">
            폴더 고르기
          </button>
        </div>
      )}
      <input ref={files} type="file" accept=".md,text/markdown" multiple hidden onChange={(e) => void start(e.target.files)} />
      <input
        ref={(el) => {
          folder.current = el
          // 폴더 고르기는 표준 속성이 아니라서 직접 붙인다
          el?.setAttribute('webkitdirectory', '')
        }}
        type="file"
        multiple
        hidden
        onChange={(e) => void start(e.target.files)}
      />
    </div>
  )
}
