import cities from '../data/cities.json'

type City = [name: string, lat: number, lng: number, country: string]
/** Thành phố gần nhất trong vòng 40km, tra ngay trên máy chủ */
export function nearestPlace(lat: number, lng: number): string | null {
  const k = Math.cos(lat * Math.PI / 180)
  let best: City | null = null, d = 40 / 111.2
  for (const c of cities as unknown as City[]) {
    const y = c[1] - lat
    if (Math.abs(y) > d) continue
    const x = Math.abs(c[2] - lng), r = Math.hypot(y, Math.min(x, 360 - x) * k)
    if (r < d) { d = r; best = c }
  }
  if (!best) return null
  return best[3] === 'VN' ? best[0] : `${best[0]}, ${new Intl.DisplayNames(['vi'], { type: 'region' }).of(best[3]) ?? best[3]}`
}
