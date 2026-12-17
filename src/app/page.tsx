import { CalendarDays, Network, NotebookPen, Waypoints, type LucideIcon } from 'lucide-react'
import Link from 'next/link'
import { buttonVariants } from '@/components/ui/button'

const FEATURES: { icon: LucideIcon; term: string; text: string }[] = [
  {
    icon: Waypoints,
    term: '그래프와 노트',
    text: '개념 하나가 노트 하나예요. 본문의 [[링크]]는 백링크로 돌아오고, 첫 화면 그래프에서 전체 연결을 봐요.',
  },
  {
    icon: Network,
    term: '관계와 구조',
    text: '포함, 다음 단계, 영향, 발전, 대립으로 이으면 위계 나무와 순서 흐름이 저절로 그려져요.',
  },
  {
    icon: CalendarDays,
    term: '공유 캘린더',
    text: '스터디 일정을 함께 올리고, 날짜마다 누가 일지를 썼는지 한눈에 봐요.',
  },
  {
    icon: NotebookPen,
    term: '훈련 일지',
    text: '하루 한 편씩 쓰고 모아 봐요. 일지에 적은 [[개념]]은 그 노트의 언급으로 쌓여요.',
  },
]

/** 그래프 뷰를 닮은 장식 그림 */
function GraphSketch({ className }: { className?: string }) {
  const nodes: [number, number, number][] = [
    [300, 210, 13], [170, 120, 9], [430, 110, 8], [470, 280, 10], [200, 330, 8], [330, 380, 7],
    [80, 210, 6], [560, 180, 6], [110, 60, 5], [260, 60, 6], [540, 380, 5], [400, 470, 5], [90, 380, 5], [620, 290, 4],
  ]
  const edges: [number, number][] = [
    [0, 1], [0, 2], [0, 3], [0, 4], [0, 5], [1, 6], [1, 8], [1, 9], [2, 7], [2, 9], [3, 7], [3, 10], [3, 13], [5, 11], [4, 12], [4, 5],
  ]
  return (
    <svg viewBox="0 0 680 520" className={className} aria-hidden>
      {edges.map(([a, b]) => (
        <line key={`${a}-${b}`} x1={nodes[a][0]} y1={nodes[a][1]} x2={nodes[b][0]} y2={nodes[b][1]} stroke="#d2c8c1" strokeWidth={1.4} />
      ))}
      {nodes.map(([x, y, r], i) => (
        <circle key={i} cx={x} cy={y} r={r} fill={i === 0 ? '#4f53b8' : i < 6 ? '#8b817a' : '#b9afa8'} />
      ))}
      <circle cx={300} cy={210} r={24} fill="none" stroke="#4f53b8" strokeOpacity={0.25} strokeWidth={8} />
    </svg>
  )
}

export default function Home() {
  return (
    <main className="relative min-h-dvh overflow-hidden bg-app">
      <GraphSketch className="pointer-events-none mx-auto mt-6 block h-auto w-[92%] max-w-xl select-none lg:absolute lg:right-[4vw] lg:top-[16vh] lg:m-0 lg:w-[min(46vw,680px)] lg:max-w-none" />

      <div className="relative z-10 max-w-[34rem] px-6 pb-16 lg:pl-[7vw] lg:pt-[16vh]">
        <p className="flex items-center gap-2 text-sm font-semibold text-ink-2">
          <span className="flex size-7 items-center justify-center rounded-md bg-accent text-on-accent">
            <Waypoints className="size-4" strokeWidth={1.75} aria-hidden />
          </span>
          연결 지도
        </p>
        <h1 className="mt-6 text-[clamp(2.25rem,5vw,3.25rem)] font-bold leading-[1.15] tracking-tight text-ink">
          연기론 스터디가
          <br />
          함께 쓰는 옵시디언
        </h1>
        <p className="mt-5 text-lg leading-relaxed text-ink-2">
          스타니슬랍스키에서 마이스너까지, 흩어진 개념을 노트로 쓰고 잇고 구조로 봐요. 일정과 훈련 일지도 한곳에 쌓여요.
        </p>

        <div className="mt-8 flex flex-wrap items-center gap-3">
          <Link href="/map" className={buttonVariants({ size: 'lg' })}>
            스터디 지도 열기
          </Link>
          <Link href="/demo" className={buttonVariants({ variant: 'outline', size: 'lg' })}>
            로그인 없이 체험하기
          </Link>
        </div>

        <dl className="mt-14 grid gap-5">
          {FEATURES.map(({ icon: Icon, term, text }) => (
            <div key={term} className="grid grid-cols-[2rem_1fr] gap-3">
              <dt className="sr-only">{term}</dt>
              <span className="flex size-8 items-center justify-center rounded-md border border-line bg-raised text-accent" aria-hidden>
                <Icon className="size-4" strokeWidth={1.75} />
              </span>
              <dd className="leading-relaxed text-ink-2">
                <span className="font-semibold text-ink">{term}</span> · {text}
              </dd>
            </div>
          ))}
        </dl>

        <p className="mt-12 text-sm text-ink-3">스터디 지도는 구글 로그인 뒤 초대 코드를 받은 스터디원만 볼 수 있어요.</p>
      </div>
    </main>
  )
}
