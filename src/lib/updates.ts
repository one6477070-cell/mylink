/**
 * 앱 업데이트 소식: 새 기능을 스터디원 모두의 '새 소식'과 '오늘'에 한 번 알린다 (사용자 요청 2026-12-23).
 * 코드에 적어 배포하면 보인다. at은 배포 직전의 지난 때로 적는다. 앞날이면 봐도 계속 '새'로 남는다 (새 소식은 그 뒤 일주일 동안 남는다)
 */
export type AppUpdate = { id: string; at: number; title: string; hint: string }

export const APP_UPDATES: AppUpdate[] = [
  {
    id: 'themes',
    at: Date.parse('2026-12-23T04:00:00Z'),
    title: '색 테마 10개가 생겼어요',
    hint: '화면 설정에서 마음에 드는 색을 골라 보세요',
  },
]
