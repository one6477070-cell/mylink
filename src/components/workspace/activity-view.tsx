'use client'

import { useState } from 'react'
import { formatWhen } from '@/lib/misc'
import { FilterChip, ViewHeader } from './bits'
import { useWs } from './context'
import { newsSince, type Section } from './seen'

const LABEL: Record<Section, string> = {
  notes: '노트',
  journals: '일지',
  feedback: '피드백',
  board: '이야기거리',
  calendar: '일정',
  manual: '매뉴얼',
  updates: '업데이트',
}

const WEEK = 7 * 24 * 60 * 60 * 1000

/**
 * 새 소식: 다른 스터디원이 한 일을 한곳에서 본다.
 * 이 칸을 열기 전에 못 본 것은 '새'로 표시하고, 지난 일주일 것도 함께 보여 준다
 */
export function ActivityView() {
  const ws = useWs()
  const [only, setOnly] = useState<Section | null>(null)
  // 열 때 한 번 정한 기준 (보는 동안 목록이 흔들리지 않게)
  const [weekAgo] = useState(() => Date.now() - WEEK)
  const all = newsSince(ws.model, ws.user.uid, (s) => Math.min(ws.since[s], weekAgo))
  const list = only ? all.filter((i) => i.section === only) : all
  const fresh = (i: (typeof all)[number]) => i.who.uid !== ws.user.uid && i.at > ws.since[i.section]
  const freshCount = all.filter(fresh).length

  return (
    <div className="thin-scroll h-full overflow-y-auto">
      <div className="reading px-6 pb-24 pt-6 md:px-12">
        <ViewHeader
          title="새 소식"
          desc={freshCount ? `마지막으로 본 뒤 새로 생긴 것이 ${freshCount}개 있어요. 지난 일주일 것도 함께 보여요.` : '마지막으로 본 뒤 새로 생긴 것은 없어요. 지난 일주일 것을 보여요.'}
        />
        <div className="mt-5 flex flex-wrap gap-1.5">
          <FilterChip active={only === null} onClick={() => setOnly(null)}>전체 {all.length}</FilterChip>
          {(Object.keys(LABEL) as Section[]).map((s) => {
            const n = all.filter((i) => i.section === s).length
            return n ? (
              <FilterChip key={s} active={only === s} onClick={() => setOnly(s)}>
                {LABEL[s]} {n}
              </FilterChip>
            ) : null
          })}
        </div>
        {list.length === 0 && (
          <p className="mt-6 rounded-lg border border-dashed border-line-strong px-4 py-6 text-sm text-ink-2">지난 일주일 동안 다른 스터디원이 한 일이 없어요.</p>
        )}
        <ul className="mt-4 divide-y divide-line rounded-lg border border-line bg-raised">
          {list.map((i, n) => (
            <li key={`${i.section}-${i.at}-${n}`}>
              <button type="button" onClick={() => (i.open.kind === 'settings' ? ws.openSettings('view') : ws.open(i.open.kind === 'manual' ? { kind: 'manual', jump: Date.now() } : i.open))} className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-hover">
                <span className="w-16 shrink-0 pt-0.5 text-xs text-ink-3">{LABEL[i.section]}</span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-x-1.5 text-[13px] text-ink-2">
                    <span className="inline-flex items-center gap-1">
                      {i.section !== 'updates' && <span className="size-1.5 shrink-0 rounded-full" style={{ background: ws.model.colorOf(i.who.uid) }} />}
                      {i.who.name}
                    </span>
                    <span>· {i.what}</span>
                    <span className="text-ink-3">· {formatWhen(i.at)}</span>
                    {fresh(i) && <span className="rounded bg-accent-soft px-1.5 text-[11px] font-semibold text-accent">새</span>}
                  </span>
                  <span className="mt-0.5 block truncate text-sm text-ink">{i.title}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
