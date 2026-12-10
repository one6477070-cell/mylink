import Link from 'next/link'
import { FloorIllustration } from '@/components/landing/floor-illustration'
import { Tape } from '@/components/tape'
import { buttonVariants } from '@/components/ui/button'

const VERBS = [
  {
    term: '던지기',
    text: '개념 하나가 노트 하나예요. 같은 개념은 누가 던져도 한 자리에 모이고, 본문은 스터디원이 같이 다듬어요.',
  },
  {
    term: '잇기',
    text: '포함, 다음 단계, 영향, 발전, 대립처럼 관계를 골라 이어요. 본문의 [[링크]]는 백링크로 돌아와요.',
  },
  {
    term: '구조',
    text: '이어 둔 관계로 위계 나무와 순서 흐름이 저절로 그려져요. 따로 목차를 쓰지 않아도 돼요.',
  },
]

export default function Home() {
  return (
    <main className="floor-grid relative min-h-dvh overflow-hidden">
      <FloorIllustration className="pointer-events-none relative -ml-[2%] mt-4 block h-auto w-[112%] select-none lg:absolute lg:right-[-5vw] lg:top-[7vh] lg:m-0 lg:w-[min(60vw,980px)]" />

      <div className="relative z-10 max-w-[32rem] px-6 pb-16 lg:pl-[7vw] lg:pt-[19vh]">
        <h1 className="mt-2 lg:mt-0">
          <Tape className="lay-in -rotate-2 whitespace-nowrap text-[clamp(3.5rem,9vw,6.5rem)]">연결 지도</Tape>
        </h1>
        <p className="mt-7 text-[clamp(1.25rem,2.4vw,1.625rem)] font-medium leading-snug text-chalk">
          연기론 스터디가 개념을 노트로 쓰고, 잇고, 구조로 보는 지도예요.
        </p>
        <p className="mt-3 leading-relaxed text-chalk-dim">
          스타니슬랍스키에서 마이스너까지, 흩어져 있던 개념이 어디에 속하고 무엇으로 이어지는지 함께 정리해요.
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
          {VERBS.map((v) => (
            <div key={v.term} className="grid grid-cols-[4rem_1fr] gap-4">
              <dt className="font-semibold text-chalk">{v.term}</dt>
              <dd className="leading-relaxed text-chalk-dim">{v.text}</dd>
            </div>
          ))}
        </dl>

        <p className="mt-12 text-sm text-chalk-dim">스터디 지도는 구글 로그인 뒤 초대 코드를 받은 스터디원만 볼 수 있어요.</p>
      </div>
    </main>
  )
}
