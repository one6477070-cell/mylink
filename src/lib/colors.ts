/**
 * 사람마다 다른 색. 화면에서 이 색은 '누가'를 뜻할 때만 쓴다
 * (선 색을 사람별로 볼 때, 일지·메모의 쓴 사람 표시).
 * 밝은 바탕에서 읽히도록 조금 가라앉힌 8색.
 */
export const PERSON_COLORS = [
  '#d0544a', // 빨강
  '#c9962a', // 겨자
  '#3f76c9', // 파랑
  '#3d9161', // 초록
  '#d27536', // 주황
  '#8460c0', // 보라
  '#c6588c', // 분홍
  '#2f98ae', // 청록
] as const

export function withAlpha(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`
}
