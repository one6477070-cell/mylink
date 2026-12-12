'use client'

import { useCallback, useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { formatWhen } from '@/lib/misc'
import type { TrashItem, TrashKind } from '@/lib/types'
import { useWs } from './context'
import { Dialog } from './dialog'

const KIND_LABEL: Record<TrashKind, string> = { note: '노트', feedback: '피드백', post: '이야기거리', event: '일정' }

/** 휴지통: 내가 지운 것만 보이고, 되돌리거나 영구히 지운다 */
export function TrashDialog({ onClose }: { onClose: () => void }) {
  const ws = useWs()
  const { store, user } = ws
  const [items, setItems] = useState<TrashItem[] | null>(null)
  const load = useCallback(() => {
    store.listTrash(user).then(setItems, () => setItems([]))
  }, [store, user])
  useEffect(load, [load])

  return (
    <Dialog title="휴지통" onClose={onClose}>
      <p className="text-[13px] text-ink-2">내가 지운 것만 보여요. 되돌리면 원래 자리로 돌아가요.</p>
      {items === null ? (
        <p className="mt-4 text-sm text-ink-3" role="status">불러오는 중…</p>
      ) : items.length === 0 ? (
        <p className="mt-4 text-sm text-ink-3">휴지통이 비어 있어요.</p>
      ) : (
        <ul className="mt-3 divide-y divide-line">
          {items.map((t) => (
            <li key={t.id} className="flex items-center gap-2 py-2">
              <span className="w-16 shrink-0 text-xs text-ink-3">{KIND_LABEL[t.kind]}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm text-ink">{t.label || '이름 없음'}</span>
                <span className="block text-xs text-ink-3">{formatWhen(t.deletedAt)}에 지웠어요</span>
              </span>
              <Button size="sm" variant="outline" onClick={() => void ws.run(() => store.restoreTrash(user, t.id), '되돌렸어요').then((ok) => ok && load())}>
                되돌리기
              </Button>
              <Button size="sm" variant="ghost" onClick={() => void ws.run(() => store.purgeTrash(user, t.id), '영구히 지웠어요').then((ok) => ok && load())}>
                영구히 지우기
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  )
}
