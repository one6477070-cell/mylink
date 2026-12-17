/**
 * 사람마다 다른 색. 화면에서 이 색은 '누가'를 뜻할 때만 쓴다
 * (선 색을 사람별로 볼 때, 일지·메모의 쓴 사람 표시).
 * 밝은 바탕에서 읽히도록 조금 가라앉힌 12색. 13번째 사람부터는 색상환을 황금각으로 돌려 만든다.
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
  '#7a8b2e', // 올리브
  '#a0623f', // 갈색
  '#5b6fb0', // 남색
  '#b5487a', // 자주
] as const

/** i번째 사람의 색 */
export function personColor(i: number): string {
  if (i < PERSON_COLORS.length) return PERSON_COLORS[i]
  const hue = Math.round((i * 137.508) % 360)
  return hslToHex(hue, 45, 45)
}

function hslToHex(h: number, s: number, l: number): string {
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100)
  const f = (n: number) => {
    const k = (n + h / 30) % 12
    const c = l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))
    return Math.round(c * 255).toString(16).padStart(2, '0')
  }
  return `#${f(0)}${f(8)}${f(4)}`
}

export function withAlpha(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`
}
