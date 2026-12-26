/** Chọn những lúc hai người cùng chụp: gần giờ nhau nhất trước, mỗi nửa tiếng một cặp, rồi xếp lại theo thời gian */
export function pickSides<T extends { at: string, gap: number }>(all: T[], max = 8) {
  const kept: T[] = [], time = (v: T) => Date.parse(`${v.at.slice(0, 19)}Z`)
  for (const v of [...all].sort((x, y) => x.gap - y.gap || time(x) - time(y))) {
    if (kept.length >= max) break
    if (kept.every(k => Math.abs(time(k) - time(v)) >= 18e5)) kept.push(v)
  }
  return kept.sort((x, y) => time(x) - time(y))
}

const APART = 14 * 864e5
/** Các cuộn cách nhau dưới 14 ngày là cùng một lần đến. Lần đang xem đặt cạnh lần đầu; đang xem lần đầu thì đặt cạnh lần gần nhất. */
export function visitOf<T extends { id: string, total: number, first: string | null, last: string | null }>(reels: T[], id: string) {
  const day = (v: string) => Date.parse(`${v.slice(0, 10)}Z`), visits: { end: number, reels: T[] }[] = []
  for (const r of reels.filter(v => v.first && v.last).sort((a, b) => day(a.first!) - day(b.first!))) {
    const now = visits.at(-1)
    if (now && day(r.first!) - now.end < APART) { now.reels.push(r); now.end = Math.max(now.end, day(r.last!)) }
    else visits.push({ end: day(r.last!), reels: [r] })
  }
  const at = visits.findIndex(v => v.reels.some(r => r.id === id))
  if (at < 0 || visits.length < 2) return null
  const other = visits[at ? 0 : visits.length - 1]!.reels.reduce((a, b) => b.total > a.total ? b : a)
  return { nth: at + 1, times: visits.length, other }
}
