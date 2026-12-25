import { createHash } from 'node:crypto'

export { filmStrip } from '../lib/display.mjs'

/** "+16.4637+107.5909/" ở cả iPhone lẫn Android */
const ISO6709 = /([+-]\d{2}(?:\.\d+)?)([+-]\d{3}(?:\.\d+)?)/

/** Giờ treo tường ở múi giờ tz của một thời điểm UTC */
export const wall = (ms: number, tz: string) => new Intl.DateTimeFormat('sv-SE', { timeZone: tz, dateStyle: 'short', timeStyle: 'medium' }).format(ms).replace(' ', 'T')

/** Đọc thời điểm, vị trí, thời lượng từ hộp moov của MP4/MOV */
export function readMoov(moov: Buffer, tz: string) {
  const text = moov.toString('latin1'), at = text.indexOf('mvhd')
  let takenAt: string | null = null, seconds: number | null = null
  if (at > 0 && at + 40 < moov.length) {
    const long = moov[at + 4] === 1, p = at + 8
    const made = long ? Number(moov.readBigUInt64BE(p)) : moov.readUInt32BE(p)
    const scale = moov.readUInt32BE(p + (long ? 16 : 8)), span = long ? Number(moov.readBigUInt64BE(p + 20)) : moov.readUInt32BE(p + 12)
    if (scale) seconds = Math.round(span / scale * 10) / 10
    const ms = (made - 2082844800) * 1000 // mốc của MP4 là năm 1904, giờ UTC
    if (made > 0 && ms > Date.UTC(1995, 0) && ms < Date.now() + 48 * 3600e3) takenAt = wall(ms, tz)
  }
  // iPhone ghi thêm giờ địa phương lúc quay, đúng cả khi đang ở nước khác
  const apple = text.includes('com.apple.quicktime.creationdate') ? /(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)[+-]\d\d:?\d\d/.exec(text)?.[1] : null
  if (apple) takenAt = apple
  const key = Math.max(text.indexOf('\xA9xyz'), text.indexOf('com.apple.quicktime.location.ISO6709')), gps = key < 0 ? null : ISO6709.exec(text.slice(key).replace(/^com\.apple\.quicktime\.location\.ISO6709/, ''))
  const lat = gps ? Number(gps[1]) : null, lng = gps ? Number(gps[2]) : null
  const ok = lat !== null && lng !== null && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && (lat !== 0 || lng !== 0)
  return { takenAt, seconds, lat: ok ? lat : null, lng: ok ? lng : null }
}

/** Tìm hộp moov mà không tải cả tệp: nhảy qua từng hộp lớn */
export async function findMoov(key: string, size: number) {
  for (let at = 0, i = 0; at + 16 <= size && i < 200; i++) {
    const h = await getRange(key, at, at + 15), type = h.toString('latin1', 4, 8)
    const n = h.readUInt32BE(0), len = n === 1 ? Number(h.readBigUInt64BE(8)) : n === 0 ? size - at : n
    if (len < 8) return null
    if (type === 'moov') return len > 32e6 || at + len > size ? null : getRange(key, at, at + len - 1)
    at += len
  }
  return null
}

export async function hashObject(key: string) {
  const h = createHash('sha256')
  for await (const c of await getStream(key)) h.update(c)
  return h.digest('hex')
}
