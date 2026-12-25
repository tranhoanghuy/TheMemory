import { createHash } from 'node:crypto'
import sharp from 'sharp'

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

/** Ghép khung hình thành một đoạn phim. Video ngang thì phim chạy dọc và ngược lại, để đoạn phim luôn vừa ô cửa slide. */
export async function filmStrip(frames: Buffer[]) {
  const first = frames[0] ? await sharp(frames[0], { limitInputPixels: 20e6 }).metadata() : { width: 16, height: 9 }
  const tall = first.width >= first.height // phim chạy dọc
  const long = 640, r = Math.min(2.4, Math.max(first.width / first.height, first.height / first.width))
  const fw = tall ? Math.round(long * 1.2) : Math.round(long * 1.2 / r), fh = tall ? Math.round(fw / r) : Math.round(long * 1.2)
  const gap = 14, band = 74, n = 3
  const w = tall ? fw + band * 2 : n * fw + (n + 1) * gap, h = tall ? n * fh + (n + 1) * gap : fh + band * 2
  const along = tall ? h : w, holes: string[] = []
  for (let p = 18; p + 34 < along; p += 62) for (const q of [20, (tall ? w : h) - 54]) holes.push(tall ? `<rect x="${q}" y="${p}" width="34" height="32" rx="6"/>` : `<rect x="${p}" y="${q}" width="32" height="34" rx="6"/>`)
  const layers = [{ input: Buffer.from(`<svg width="${w}" height="${h}"><g fill="#FAFCFB">${holes.join('')}</g></svg>`), left: 0, top: 0 }]
  for (let i = 0; i < n; i++) {
    const src = frames[Math.min(i, frames.length - 1)]
    const input = src
      ? await sharp(src, { limitInputPixels: 20e6 }).resize(fw, fh, { fit: 'cover' }).toBuffer()
      : await sharp({ create: { width: fw, height: fh, channels: 3, background: '#3a2417' } }).png().toBuffer() // máy gửi không đọc được video: khung chưa tráng
    layers.push({ input, left: tall ? band : gap + i * (fw + gap), top: tall ? gap + i * (fh + gap) : band })
  }
  return sharp({ create: { width: w, height: h, channels: 3, background: '#15110F' } }).composite(layers).png().toBuffer()
}
