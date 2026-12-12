'use client'

import { BellOff, BellRing, Send } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { DEFAULT_PUSH_KINDS, PUSH_KINDS, deviceId, deviceName, type PushDevice, type PushKind } from '@/lib/push'
import { cn } from '@/lib/utils'
import { useWs } from './context'

/**
 * 화면 설정 → 알림: 이 기기에서 푸시 알림을 켜고, 받을 종류를 고른다.
 * 기기마다 따로다 (휴대폰은 켜고 컴퓨터는 끄는 식). 아이폰은 홈 화면에 추가한 앱에서만 된다 (iOS 16.4 이상)
 */
export function PushSettings() {
  const ws = useWs()
  const [state, setState] = useState<'loading' | 'unsupported' | 'ios-browser' | 'off' | 'on' | 'denied'>('loading')
  const [device, setDevice] = useState<PushDevice | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let alive = true
    void (async () => {
      const ua = navigator.userAgent
      const ios = /iPhone|iPad/.test(ua)
      const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
      const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
      let next: typeof state = 'off'
      let found: PushDevice | null = null
      if (!supported) next = ios && !standalone ? 'ios-browser' : 'unsupported'
      else if (Notification.permission === 'denied') next = 'denied'
      else {
        const reg = await navigator.serviceWorker.getRegistration('/sw.js')
        const sub = await reg?.pushManager.getSubscription()
        if (sub) {
          found = await ws.store.getPushDevice(ws.user, await deviceId(ws.user.uid, sub.endpoint)).catch(() => null)
          if (found) next = 'on'
        }
      }
      if (!alive) return
      setDevice(found)
      setState(next)
    })()
    return () => {
      alive = false
    }
  }, [ws.store, ws.user])

  const turnOn = async () => {
    setBusy(true)
    try {
      const perm = await Notification.requestPermission()
      if (perm !== 'granted') {
        setState(perm === 'denied' ? 'denied' : 'off')
        return
      }
      await navigator.serviceWorker.register('/sw.js')
      const reg = await navigator.serviceWorker.ready
      const sub =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: fromB64(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? '') }))
      const json = sub.toJSON()
      const d: PushDevice = {
        id: await deviceId(ws.user.uid, sub.endpoint),
        endpoint: sub.endpoint,
        p256dh: json.keys?.p256dh ?? '',
        auth: json.keys?.auth ?? '',
        kinds: device?.kinds ?? DEFAULT_PUSH_KINDS,
        device: deviceName(navigator.userAgent),
      }
      if (await ws.run(() => ws.store.savePushDevice(ws.user, d), '이 기기에서 알림을 받아요')) {
        setDevice(d)
        setState('on')
      }
    } catch (e) {
      ws.say(e instanceof Error ? `알림을 켜지 못했어요: ${e.message}` : '알림을 켜지 못했어요', 'error')
    } finally {
      setBusy(false)
    }
  }

  const turnOff = async () => {
    if (!device) return
    setBusy(true)
    const reg = await navigator.serviceWorker.getRegistration('/sw.js')
    await (await reg?.pushManager.getSubscription())?.unsubscribe().catch(() => false)
    if (await ws.run(() => ws.store.removePushDevice(ws.user, device.id), '이 기기 알림을 껐어요')) {
      setDevice(null)
      setState('off')
    }
    setBusy(false)
  }

  const toggle = (k: PushKind) => {
    if (!device) return
    const kinds = device.kinds.includes(k) ? device.kinds.filter((x) => x !== k) : [...device.kinds, k]
    setDevice({ ...device, kinds })
    void ws.run(() => ws.store.setPushKinds(ws.user, device.id, kinds))
  }

  const test = () => void ws.run(() => ws.store.notify(ws.user, { kind: 'manual', title: '시험 알림', body: '이 기기에서 알림이 잘 와요.', test: true }), '시험 알림을 보냈어요')

  if (ws.store.mode !== 'team' || !ws.store.pushReady) {
    return (
      <p className="rounded-lg border border-dashed border-line-strong px-4 py-4 text-sm leading-relaxed text-ink-2">
        {ws.store.mode !== 'team' ? '체험 모드에서는 알림을 받을 수 없어요. 스터디 지도에 로그인하면 켤 수 있어요.' : '알림 설정이 아직 준비되지 않았어요. 운영진이 알림 키를 넣으면 켤 수 있어요.'}
      </p>
    )
  }

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-line bg-surface p-3.5">
        <p className="text-sm font-medium text-ink">이 기기에서 알림 받기</p>
        <p className="mt-0.5 text-xs leading-relaxed text-ink-2">
          {state === 'loading' && '확인하는 중이에요…'}
          {state === 'unsupported' && '이 브라우저는 알림을 받을 수 없어요. 크롬·사파리·엣지 최신판에서 열어 주세요.'}
          {state === 'ios-browser' && '아이폰·아이패드는 홈 화면에 추가한 앱에서만 알림을 받을 수 있어요 (iOS 16.4 이상). 사파리 공유 단추 → 홈 화면에 추가 → 그 앱에서 다시 켜 주세요.'}
          {state === 'denied' && '이 브라우저에서 알림을 막아 두었어요. 브라우저(또는 휴대폰) 설정에서 이 사이트의 알림을 허용한 뒤 다시 켜 주세요.'}
          {state === 'off' && '켜면 다른 스터디원이 한 일 중 고른 것만 이 기기로 알려 줘요. 기기마다 따로 켜요.'}
          {state === 'on' && `${device?.device ?? '이 기기'}에서 알림을 받고 있어요. 내가 한 일은 나에게 오지 않아요.`}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {state === 'off' && (
            <Button size="sm" onClick={() => void turnOn()} disabled={busy}>
              <BellRing /> 알림 켜기
            </Button>
          )}
          {state === 'on' && (
            <>
              <Button size="sm" variant="outline" onClick={test} disabled={busy}>
                <Send /> 시험 알림 보내기
              </Button>
              <Button size="sm" variant="ghost" onClick={() => void turnOff()} disabled={busy}>
                <BellOff /> 이 기기 알림 끄기
              </Button>
            </>
          )}
        </div>
      </div>

      <fieldset disabled={state !== 'on'} className={cn(state !== 'on' && 'opacity-50')}>
        <legend className="text-sm font-medium text-ink">받을 알림</legend>
        <ul className="mt-1.5 divide-y divide-line rounded-lg border border-line">
          {PUSH_KINDS.map((k) => (
            <li key={k.id}>
              <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5">
                <input type="checkbox" className="size-4 accent-[var(--accent)]" checked={device?.kinds.includes(k.id) ?? k.default} onChange={() => toggle(k.id)} />
                <span className="flex-1">
                  <span className="block text-sm text-ink">{k.label}</span>
                  <span className="block text-xs text-ink-2">{k.hint}</span>
                </span>
              </label>
            </li>
          ))}
        </ul>
      </fieldset>
    </div>
  )
}

/** VAPID 공개 키(base64url) → 바이트 */
function fromB64(s: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (s.length % 4)) % 4)
  const raw = atob((s + pad).replace(/-/g, '+').replace(/_/g, '/'))
  const out = new Uint8Array(new ArrayBuffer(raw.length))
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i)
  return out
}
