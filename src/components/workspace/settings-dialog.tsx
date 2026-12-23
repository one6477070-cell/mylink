'use client'

import { Bell, ChevronDown, ChevronUp, Eye, EyeOff, Keyboard, LayoutPanelLeft, SlidersHorizontal, Smartphone, type LucideIcon } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { RESERVED, comboFromEvent, formatCombo, isUsableCombo } from '@/lib/hotkeys'
import { PALETTES, type BodyFont, type FontSize, type Home, type MobileStyle, type Theme } from '@/lib/settings'
import { cn } from '@/lib/utils'
import { DEFAULT_HOTKEYS, hotkeyOf, type Command } from './commands'
import { useWs, type SettingsTab } from './context'
import { Dialog } from './dialog'
import { MORE_FIRST, mobileOrder } from './mobile-bar'
import { PushSettings } from './push-settings'
import { RIBBON_DEFAULT_HIDDEN, ribbonOrder } from './ribbon'

/**
 * 화면 설정: 보기(밝기·글자 크기·본문 폭·글꼴·처음 화면), 아이콘 줄(순서·숨기기), 단축키(바꾸기).
 * 내 계정에 저장한다. 다른 스터디원 화면은 바뀌지 않는다.
 * '이 기기에서만' 글자 크기는 이 브라우저에만 둔다
 */
export function SettingsDialog({
  tab: initialTab,
  commands,
  deviceFontSize,
  onDeviceFontSize,
  onClose,
}: {
  tab: SettingsTab
  commands: Command[]
  deviceFontSize: FontSize | null
  onDeviceFontSize: (v: FontSize | null) => void
  onClose: () => void
}) {
  const ws = useWs()
  const [tab, setTab] = useState<SettingsTab>(initialTab)
  const tabs: { id: SettingsTab; label: string; icon: LucideIcon }[] = [
    { id: 'view', label: '보기', icon: SlidersHorizontal },
    { id: 'ribbon', label: '아이콘 줄', icon: LayoutPanelLeft },
    { id: 'mobile', label: '아래 줄', icon: Smartphone },
    { id: 'hotkeys', label: '단축키', icon: Keyboard },
    { id: 'push', label: '알림', icon: Bell },
  ]
  return (
    <Dialog title="화면 설정" onClose={onClose} wide>
      <div role="tablist" aria-label="설정 칸" className="mb-4 flex gap-1 rounded-lg bg-surface p-1">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={cn('flex flex-1 items-center justify-center gap-1.5 rounded-md py-1.5 text-[13px]', tab === t.id ? 'bg-raised font-semibold text-ink shadow-sm' : 'text-ink-2 hover:text-ink')}
          >
            <t.icon className="size-3.5" strokeWidth={1.75} aria-hidden />
            {t.label}
          </button>
        ))}
      </div>
      {tab === 'view' && <ViewTab deviceFontSize={deviceFontSize} onDeviceFontSize={onDeviceFontSize} />}
      {tab === 'ribbon' && <RibbonTab />}
      {tab === 'mobile' && <MobileTab />}
      {tab === 'hotkeys' && <HotkeysTab commands={commands} />}
      {tab === 'push' && <PushSettings />}
      <p className="mt-5 border-t border-line pt-3 text-xs leading-relaxed text-ink-2">
        {tab === 'push'
          ? '알림은 기기마다 따로 켜고 골라요. 다른 스터디원에게는 아무것도 바뀌지 않아요.'
          : ws.store.mode === 'team'
          ? '내 계정에 저장돼요. 어느 기기에서 로그인해도 같은 설정으로 열리고, 다른 스터디원 화면은 바뀌지 않아요.'
          : '체험 모드라 이 브라우저에만 저장돼요. 스터디 지도에 로그인하면 계정에 따로 저장돼요.'}
      </p>
    </Dialog>
  )
}

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2.5">
      <div className="min-w-40 flex-1">
        <p className="text-sm font-medium text-ink">{label}</p>
        {hint && <p className="mt-0.5 text-xs leading-relaxed text-ink-2">{hint}</p>}
      </div>
      {children}
    </div>
  )
}

function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex rounded-lg border border-line bg-surface p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn('rounded-md px-3 py-1 text-[13px]', value === o.value ? 'bg-accent text-on-accent' : 'text-ink-2 hover:text-ink')}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

const SIZES: { value: FontSize; label: string }[] = [
  { value: 'small', label: '작게' },
  { value: 'normal', label: '보통' },
  { value: 'large', label: '크게' },
]

function ViewTab({ deviceFontSize, onDeviceFontSize }: { deviceFontSize: FontSize | null; onDeviceFontSize: (v: FontSize | null) => void }) {
  const ws = useWs()
  const s = ws.settings
  const onDevice = deviceFontSize !== null
  return (
    <div className="divide-y divide-line">
      <Row label="화면 밝기" hint="기기 따라: 휴대폰·컴퓨터의 어둡게 설정을 따라가요">
        <Segmented<Theme>
          label="화면 밝기"
          value={s.theme}
          onChange={(theme) => ws.updateSettings({ theme })}
          options={[
            { value: 'light', label: '밝게' },
            { value: 'dark', label: '어둡게' },
            { value: 'system', label: '기기 따라' },
          ]}
        />
      </Row>
      <div className="py-2.5">
        <p className="text-sm font-medium text-ink">색 테마</p>
        <p className="mt-0.5 text-xs leading-relaxed text-ink-2">누르면 바로 바뀌어요. 위의 화면 밝기를 누르면 기본 색으로 돌아와요.</p>
        <div role="radiogroup" aria-label="색 테마" className="mt-3 grid grid-cols-5 gap-x-1 gap-y-3">
          {PALETTES.map((p) => (
            <button
              key={p.id}
              type="button"
              role="radio"
              aria-checked={s.theme === p.id}
              onClick={() => ws.updateSettings({ theme: p.id })}
              className={cn('flex flex-col items-center gap-1.5 rounded-lg px-0.5 py-1.5 text-center text-xs leading-tight', s.theme === p.id ? 'bg-accent-soft font-semibold text-accent' : 'text-ink-2 hover:bg-hover')}
            >
              {/* 견본: 왼쪽 바탕색, 오른쪽 칸 색, 가운데 강조색 */}
              <span
                data-palette={p.id}
                aria-hidden
                className="swatch flex size-10 items-center justify-center rounded-full border border-line-strong bg-[linear-gradient(90deg,var(--app)_50%,var(--surface)_50%)]"
              >
                <span className="size-4 rounded-full bg-accent" />
              </span>
              {p.label}
            </button>
          ))}
        </div>
      </div>
      <div className="py-2.5">
        <Row label="본문 글자 크기" hint="노트·일지·배우 페이지·매뉴얼 본문과 고치는 칸">
          <Segmented<FontSize>
            label="본문 글자 크기"
            value={deviceFontSize ?? s.fontSize}
            onChange={(v) => (onDevice ? onDeviceFontSize(v) : ws.updateSettings({ fontSize: v }))}
            options={SIZES}
          />
        </Row>
        <label className="flex items-center gap-2 text-[13px] text-ink-2">
          <input
            type="checkbox"
            checked={onDevice}
            onChange={(e) => onDeviceFontSize(e.target.checked ? s.fontSize : null)}
            className="accent-[var(--accent)]"
          />
          이 기기에서만 다르게 (예: 휴대폰에서만 크게)
        </label>
        <p className="prose-note mt-3 rounded-lg border border-line bg-surface px-4 py-3">
          상상의 상황 속에서 진실하게 사는 것. 상대에게서 출발한다.
        </p>
      </div>
      <Row label="본문 폭" hint="읽기 좋은 폭: 한 줄에 40자 안팎으로 묶어요">
        <Segmented<'narrow' | 'wide'>
          label="본문 폭"
          value={s.wide ? 'wide' : 'narrow'}
          onChange={(v) => ws.updateSettings({ wide: v === 'wide' })}
          options={[
            { value: 'narrow', label: '읽기 좋은 폭' },
            { value: 'wide', label: '넓게' },
          ]}
        />
      </Row>
      <Row label="고칠 때" hint="바로 보기: 쓰는 줄만 마크다운 글자가 보이고 나머지는 읽는 모양 그대로예요">
        <Segmented<'live' | 'source'>
          label="고칠 때"
          value={s.livePreview ? 'live' : 'source'}
          onChange={(v) => ws.updateSettings({ livePreview: v === 'live' })}
          options={[
            { value: 'live', label: '바로 보기' },
            { value: 'source', label: '마크다운 글자' },
          ]}
        />
      </Row>
      <Row label="본문 글꼴">
        <Segmented<BodyFont>
          label="본문 글꼴"
          value={s.font}
          onChange={(font) => ws.updateSettings({ font })}
          options={[
            { value: 'sans', label: '고딕' },
            { value: 'serif', label: '명조' },
          ]}
        />
      </Row>
      <Row label="처음 열 화면" hint="지난번 그대로: 열어 둔 탭을 다시 열어요">
        <Segmented<Home>
          label="처음 열 화면"
          value={s.home}
          onChange={(home) => ws.updateSettings({ home })}
          options={[
            { value: 'last', label: '지난번 그대로' },
            { value: 'graph', label: '그래프' },
            { value: 'journal', label: '오늘' },
          ]}
        />
      </Row>
    </div>
  )
}

function RibbonTab() {
  const ws = useWs()
  const s = ws.settings
  const customized = s.ribbonOrder.length > 0 || s.ribbonHidden.length > 0
  const hidden = customized ? s.ribbonHidden : RIBBON_DEFAULT_HIDDEN
  const items = ribbonOrder(s.ribbonOrder, hidden)
  // 하나라도 바꾸면 순서와 숨김을 통째로 저장한다 (기본 숨김과 구분하려고)
  const save = (order: string[], nextHidden: string[]) => ws.updateSettings({ ribbonOrder: order, ribbonHidden: nextHidden })
  const move = (i: number, d: -1 | 1) => {
    const ids = items.map((x) => x.id)
    const j = i + d
    if (j < 0 || j >= ids.length) return
    ;[ids[i], ids[j]] = [ids[j], ids[i]]
    save(ids, hidden)
  }
  const toggle = (id: string) => save(items.map((x) => x.id), hidden.includes(id) ? hidden.filter((x) => x !== id) : [...hidden, id])

  return (
    <div>
      <p className="mb-3 text-[13px] leading-relaxed text-ink-2">왼쪽 아이콘 줄의 순서를 바꾸거나 잘 안 쓰는 것을 숨겨요. 숨긴 것도 명령 찾기({formatCombo(ws.hotkey('palette')) || '명령 찾기'})로 열 수 있어요. 휴대폰 아래 줄은 옆 칸에서 따로 바꿔요.</p>
      <ul className="divide-y divide-line rounded-lg border border-line">
        {items.map((d, i) => (
          <li key={d.id} className={cn('flex items-center gap-2 px-3 py-1.5', d.hidden && 'opacity-60')}>
            <d.icon className="size-4 shrink-0 text-ink-2" strokeWidth={1.75} aria-hidden />
            <span className="flex-1 text-sm text-ink">{d.label}</span>
            <Button size="icon" variant="ghost" className="size-7" aria-label={`${d.label} 위로`} disabled={i === 0} onClick={() => move(i, -1)}>
              <ChevronUp />
            </Button>
            <Button size="icon" variant="ghost" className="size-7" aria-label={`${d.label} 아래로`} disabled={i === items.length - 1} onClick={() => move(i, 1)}>
              <ChevronDown />
            </Button>
            <Button size="icon" variant="ghost" className="size-7" aria-label={d.hidden ? `${d.label} 보이기` : `${d.label} 숨기기`} aria-pressed={!d.hidden} onClick={() => toggle(d.id)}>
              {d.hidden ? <EyeOff /> : <Eye />}
            </Button>
          </li>
        ))}
      </ul>
      {customized && (
        <Button size="sm" variant="outline" className="mt-3" onClick={() => ws.updateSettings({ ribbonOrder: [], ribbonHidden: [] })}>
          기본 순서로 되돌리기
        </Button>
      )}
    </div>
  )
}

function MobileTab() {
  const ws = useWs()
  const s = ws.settings
  const items = mobileOrder(s.mobileOrder, s.mobileHidden)
  const save = (order: string[], hidden: string[]) => ws.updateSettings({ mobileOrder: order, mobileHidden: hidden })
  const move = (i: number, d: -1 | 1) => {
    const ids = items.map((x) => x.id)
    const j = i + d
    if (j < 0 || j >= ids.length) return
    ;[ids[i], ids[j]] = [ids[j], ids[i]]
    save(ids, s.mobileHidden)
  }
  const toggle = (id: string) =>
    save(items.map((x) => x.id), s.mobileHidden.includes(id) ? s.mobileHidden.filter((x) => x !== id) : [...s.mobileHidden, id])
  const styles: { id: MobileStyle; label: string; hint: string }[] = [
    { id: 'scroll', label: '옆으로 밀기', hint: '모든 칸을 한 줄에 두고 옆으로 밀어서 봐요' },
    { id: 'more', label: '더 보기', hint: '앞의 네 칸만 두고 나머지는 더 보기 안에 넣어요 (기본)' },
  ]
  const customized = s.mobileOrder.length > 0 || s.mobileHidden.length > 0

  return (
    <div>
      <p className="mb-3 text-[13px] leading-relaxed text-ink-2">휴대폰(좁은 화면) 아래 줄의 방식과 칸 순서를 내 마음대로 바꿔요. 내 계정 메뉴는 늘 맨 끝에 있어요.</p>
      <div role="radiogroup" aria-label="아래 줄 방식" className="mb-4 grid grid-cols-2 gap-2">
        {styles.map((o) => (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={s.mobileStyle === o.id}
            onClick={() => ws.updateSettings({ mobileStyle: o.id })}
            className={cn(
              'rounded-lg border p-2.5 text-left',
              s.mobileStyle === o.id ? 'border-accent bg-accent-soft' : 'border-line hover:bg-hover',
            )}
          >
            <span className={cn('block text-sm font-semibold', s.mobileStyle === o.id ? 'text-accent' : 'text-ink')}>{o.label}</span>
            <span className="mt-0.5 block text-xs leading-relaxed text-ink-2">{o.hint}</span>
          </button>
        ))}
      </div>
      <ul className="divide-y divide-line rounded-lg border border-line">
        {items.map((d, i) => (
          <li key={d.id} className={cn('flex items-center gap-2 px-3 py-1.5', d.hidden && 'opacity-60')}>
            <d.icon className="size-4 shrink-0 text-ink-2" strokeWidth={1.75} aria-hidden />
            <span className="flex-1 text-sm text-ink">
              {d.label}
              {s.mobileStyle === 'more' && !d.hidden && items.filter((x) => !x.hidden).indexOf(d) >= MORE_FIRST && (
                <span className="ml-1.5 text-xs text-ink-2">더 보기 안</span>
              )}
            </span>
            <Button size="icon" variant="ghost" className="size-7" aria-label={`${d.label} 앞으로`} disabled={i === 0} onClick={() => move(i, -1)}>
              <ChevronUp />
            </Button>
            <Button size="icon" variant="ghost" className="size-7" aria-label={`${d.label} 뒤로`} disabled={i === items.length - 1} onClick={() => move(i, 1)}>
              <ChevronDown />
            </Button>
            <Button size="icon" variant="ghost" className="size-7" aria-label={d.hidden ? `${d.label} 보이기` : `${d.label} 숨기기`} aria-pressed={!d.hidden} onClick={() => toggle(d.id)}>
              {d.hidden ? <EyeOff /> : <Eye />}
            </Button>
          </li>
        ))}
      </ul>
      {customized && (
        <Button size="sm" variant="outline" className="mt-3" onClick={() => ws.updateSettings({ mobileOrder: [], mobileHidden: [] })}>
          기본 순서로 되돌리기
        </Button>
      )}
    </div>
  )
}

/** 바꿀 수 없는 키 (글 쓰는 중이거나 브라우저 기본과 맞춘 것) */
const FIXED: { keys: string; label: string }[] = [
  { keys: 'Mod+K', label: '찾기 (⌘O와 같아요)' },
  { keys: 'Alt+ArrowLeft', label: '뒤로' },
  { keys: 'Alt+ArrowRight', label: '앞으로' },
  { keys: 'Mod+S', label: '본문을 고치는 중: 저장' },
  { keys: 'Mod+Enter', label: '본문을 고치는 중: 저장하고 읽기' },
]

function HotkeysTab({ commands }: { commands: Command[] }) {
  const ws = useWs()
  const s = ws.settings
  const [recording, setRecording] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const list = commands.filter((c) => !c.hidden || c.id === 'palette')

  useEffect(() => {
    if (!recording) return
    const onKey = (e: KeyboardEvent) => {
      // 다른 단축키와 창 닫기(Esc)보다 먼저 받는다
      e.preventDefault()
      e.stopImmediatePropagation()
      if (e.key === 'Escape') {
        setRecording(null)
        setNote(null)
        return
      }
      const combo = comboFromEvent(e)
      if (!combo) return
      if (!isUsableCombo(combo)) {
        setNote('⌘(Ctrl)이나 ⌥(Alt)를 함께 눌러 주세요. 글을 쓸 때 겹치지 않게요.')
        return
      }
      if (RESERVED.has(combo)) {
        setNote(`${formatCombo(combo)}는 브라우저가 먼저 쓰는 키라서 고를 수 없어요.`)
        return
      }
      const other = list.find((c) => c.id !== recording && hotkeyOf(c.id, s) === combo)
      ws.updateSettings((old) => ({
        ...old,
        hotkeys: { ...old.hotkeys, [recording]: combo, ...(other ? { [other.id]: '' } : {}) },
      }))
      setNote(other ? `${formatCombo(combo)}는 '${other.label}'에서 빼고 여기에 넣었어요.` : null)
      setRecording(null)
    }
    window.addEventListener('keydown', onKey, { capture: true })
    return () => window.removeEventListener('keydown', onKey, { capture: true })
  }, [recording, list, s, ws])

  const groups = [...new Set(list.map((c) => c.group))]
  return (
    <div>
      <p className="mb-3 text-[13px] leading-relaxed text-ink-2">
        ‘바꾸기’를 누르고 새 키를 눌러요. ⌘W·⌘T·⌘N처럼 브라우저가 먼저 쓰는 키는 고를 수 없어요. 모든 명령은 명령 찾기({formatCombo(ws.hotkey('palette')) || '없음'})에서도 찾을 수 있어요.
      </p>
      {note && (
        <p role="status" className="mb-3 rounded-md bg-accent-soft px-3 py-2 text-[13px] text-ink">
          {note}
        </p>
      )}
      {groups.map((g) => (
        <section key={g} className="mb-4">
          <h3 className="mb-1 text-[11px] font-semibold text-ink-2">{g}</h3>
          <ul className="divide-y divide-line rounded-lg border border-line">
            {list
              .filter((c) => c.group === g)
              .map((c) => {
                const key = hotkeyOf(c.id, s)
                const changed = c.id in s.hotkeys && s.hotkeys[c.id] !== (DEFAULT_HOTKEYS[c.id] ?? '')
                const isRec = recording === c.id
                return (
                  <li key={c.id} className="flex flex-wrap items-center gap-2 px-3 py-1.5">
                    <c.icon className="size-4 shrink-0 text-ink-2" strokeWidth={1.75} aria-hidden />
                    <span className="min-w-0 flex-1 text-sm text-ink">{c.label}</span>
                    {isRec ? (
                      <span className="text-[13px] font-medium text-accent">새 키를 눌러요 · Esc 그만두기</span>
                    ) : key ? (
                      <kbd className="rounded border border-line bg-surface px-1.5 font-sans text-xs text-ink">{formatCombo(key)}</kbd>
                    ) : (
                      <span className="text-xs text-ink-3">없음</span>
                    )}
                    <Button size="sm" variant="ghost" onClick={() => { setNote(null); setRecording(isRec ? null : c.id) }}>
                      {isRec ? '그만두기' : '바꾸기'}
                    </Button>
                    {key && !isRec && (
                      <Button size="sm" variant="ghost" onClick={() => ws.updateSettings((old) => ({ ...old, hotkeys: { ...old.hotkeys, [c.id]: '' } }))}>
                        지우기
                      </Button>
                    )}
                    {changed && !isRec && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          ws.updateSettings((old) => {
                            const rest = { ...old.hotkeys }
                            delete rest[c.id]
                            return { ...old, hotkeys: rest }
                          })
                        }
                      >
                        기본값
                      </Button>
                    )}
                  </li>
                )
              })}
          </ul>
        </section>
      ))}
      <section>
        <h3 className="mb-1 text-[11px] font-semibold text-ink-2">늘 같은 키</h3>
        <ul className="divide-y divide-line rounded-lg border border-line">
          {FIXED.map((f) => (
            <li key={f.keys} className="flex items-center gap-2 px-3 py-1.5">
              <span className="flex-1 text-sm text-ink">{f.label}</span>
              <kbd className="rounded border border-line bg-surface px-1.5 font-sans text-xs text-ink">{formatCombo(f.keys)}</kbd>
            </li>
          ))}
          <li className="flex items-center gap-2 px-3 py-1.5">
            <span className="flex-1 text-sm text-ink">본문에서 노트 이어 쓰기</span>
            <kbd className="rounded border border-line bg-surface px-1.5 font-sans text-xs text-ink">[[</kbd>
          </li>
        </ul>
      </section>
    </div>
  )
}
