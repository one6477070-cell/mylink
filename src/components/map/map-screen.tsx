'use client'

import { useEffect, useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { addDays, todayKey } from '@/lib/dates'
import { describeError } from '@/lib/misc'
import { getStore } from '@/lib/store'
import type { MapStore } from '@/lib/store/types'
import type { MapData, Person } from '@/lib/types'
import { FullscreenMessage, JoinGate, SignInGate } from './gates'
import { Workspace } from '@/components/workspace/workspace'

/** 일지·피드백은 처음에 이만큼만 받는다 (쌓일수록 느려지지 않고, 무료 읽기 한도를 아끼게) */
export const RECENT_DAYS = 120

/**
 * 지도에 들어가는 순서: 저장소 준비 → 로그인 → 멤버 확인(초대 코드) → 지도 받기.
 * 체험 모드는 로그인과 멤버 확인을 바로 통과한다.
 */
export default function MapScreen({ demo }: { demo: boolean }) {
  const [store, setStore] = useState<MapStore | null>(null)
  const [user, setUser] = useState<Person | null | undefined>(undefined)
  const [membership, setMembership] = useState<{ uid: string; ok: boolean } | null>(null)
  const [map, setMap] = useState<{ uid: string; data: MapData } | null>(null)
  // 오류는 어느 계정에서 났는지와 같이 둔다 (uid null = 로그인 전, 저장소 준비 중)
  const [error, setError] = useState<{ uid: string | null; text: string } | null>(null)
  // 더 오래된 일지·피드백까지 불러왔는지 (이 화면에서만)
  const [historyAll, setHistoryAll] = useState(false)

  useEffect(() => {
    let alive = true
    getStore(demo ? 'demo' : 'auto').then(
      (s) => alive && setStore(s),
      (e) => alive && setError({ uid: null, text: describeError(e) }),
    )
    return () => {
      alive = false
    }
  }, [demo])

  useEffect(() => {
    if (!store) return
    return store.watchUser(setUser)
  }, [store])

  useEffect(() => {
    if (!store || !user) return
    let alive = true
    store.isMember(user).then(
      (ok) => alive && setMembership({ uid: user.uid, ok }),
      (e) => alive && setError({ uid: user.uid, text: describeError(e) }),
    )
    return () => {
      alive = false
    }
  }, [store, user])

  const uid = user?.uid ?? null
  const memberKnown = uid !== null && membership?.uid === uid
  const isMember = memberKnown && membership.ok

  useEffect(() => {
    if (!store || !uid || !isMember) return
    const since = historyAll ? null : addDays(todayKey(), -RECENT_DAYS)
    return store.watchMap(
      (data) => setMap({ uid, data }),
      (e) => setError({ uid, text: describeError(e) }),
      { since },
    )
  }, [store, uid, isMember, historyAll])

  // 스터디에서 쓰는 이름: 멤버 문서의 이름이 있으면 그것 (구글 이름은 처음 값일 뿐)
  const memberName = map?.data.members.find((m) => m.uid === uid)?.name
  const me = useMemo(() => (user ? { uid: user.uid, name: memberName ?? user.name } : null), [user, memberName])

  // 로그아웃하거나 다른 계정으로 들어오면 앞 계정에서 난 오류는 보이지 않는다
  const shownError = error && (error.uid === null || error.uid === uid) ? error.text : null

  if (shownError) {
    return (
      <FullscreenMessage
        title="지도"
        body={shownError}
        action={
          <Button variant="outline" onClick={() => window.location.reload()}>
            다시 불러오기
          </Button>
        }
      />
    )
  }
  if (!store || user === undefined) return <FullscreenMessage title="지도" body="지도를 펼치는 중이에요." />
  if (user === null) return <SignInGate store={store} />
  if (!memberKnown) return <FullscreenMessage title="지도" body="스터디원인지 확인하는 중이에요." />
  if (!isMember) {
    return <JoinGate store={store} user={user} onJoined={() => setMembership({ uid: user.uid, ok: true })} />
  }
  if (!map || map.uid !== user.uid) return <FullscreenMessage title="지도" body="지도를 펼치는 중이에요." />

  const notice =
    store.mode === 'demo' && !demo
      ? '아직 Firebase를 연결하지 않아서 체험 모드로 열렸어요. 이 브라우저에만 저장되고, 다른 사람은 볼 수 없어요.'
      : undefined

  return (
    <Workspace
      store={store}
      user={me ?? user}
      data={map.data}
      notice={notice}
      onLoadAll={historyAll ? undefined : () => setHistoryAll(true)}
    />
  )
}
