import { createHash } from 'node:crypto'
import exifr from 'exifr'
import sharp, { type Sharp } from 'sharp'
import { isVideo, sniff } from '#shared/utils/limits'

export class BadImage extends Error {}
const MAX_PIXELS = 120e6

let running = 0
const waiting: (() => void)[] = []
/** Giải mã ảnh tốn bộ nhớ, nên chỉ làm hai tấm một lúc */
async function slot<T>(fn: () => Promise<T>): Promise<T> {
  if (running >= 2) await new Promise<void>(r => waiting.push(r))
  running++
  try { return await fn() }
  finally { running--; waiting.shift()?.() }
}

/** "2024:03:14 17:20:05" thành "2024-03-14T17:20:05"; bỏ ngày vô lý của máy ảnh chưa chỉnh giờ */
export function exifDate(v: unknown): string | null {
  const m = /^(\d{4}):(\d\d):(\d\d)[ T](\d\d):(\d\d):(\d\d)/.exec(String(v ?? ''))
  if (!m) return null
  const iso = `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}`, t = Date.parse(`${iso}Z`)
  if (Number.isNaN(t) || new Date(t).toISOString().slice(0, 19) !== iso) return null
  return Number(m[1]) >= 1950 && t < Date.now() + 48 * 3600e3 ? iso : null
}

export async function readMeta(buf: Buffer) {
  const tags = await exifr.parse(buf, { pick: ['DateTimeOriginal', 'CreateDate'], reviveValues: false }).catch(() => null)
  const gps = await exifr.gps(buf).catch(() => null)
  const ok = gps && Math.abs(gps.latitude) <= 90 && Math.abs(gps.longitude) <= 180 && (gps.latitude !== 0 || gps.longitude !== 0)
  return { takenAt: exifDate(tags?.DateTimeOriginal) ?? exifDate(tags?.CreateDate), lat: ok ? gps.latitude : null, lng: ok ? gps.longitude : null }
}

/** Tạo bản hiển thị. Bản gốc không bao giờ bị sửa; bản hiển thị không mang EXIF hay GPS. */
export const develop = (buf: Buffer) => slot(async () => {
  const mime = sniff(buf)
  if (!mime || isVideo(mime)) throw new BadImage('type')
  try {
    let base: Sharp
    if (mime === 'image/heic') {
      const raw = await decodeHeic({ buffer: new Uint8Array(buf) }) // libheif tự xoay theo hướng chụp
      if (raw.width * raw.height > MAX_PIXELS) throw new BadImage('pixels')
      base = sharp(Buffer.from(raw.data.buffer, raw.data.byteOffset, raw.data.byteLength), { raw: { width: raw.width, height: raw.height, channels: 4 } }).removeAlpha()
    }
    else base = sharp(buf, { limitInputPixels: MAX_PIXELS }).rotate().flatten({ background: '#ffffff' })
    const hi = await base.resize(2048, 2048, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 82 }).toBuffer({ resolveWithObject: true })
    const [sm, tiny] = await Promise.all([
      sharp(hi.data).resize(640, 640, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 70 }).toBuffer(),
      sharp(hi.data).resize(12, 12, { fit: 'inside' }).webp({ quality: 40 }).toBuffer(),
    ])
    return { mime: mime as string, hi: hi.data, sm, width: hi.info.width, height: hi.info.height, blur: `data:image/webp;base64,${tiny.toString('base64')}`, sha256: createHash('sha256').update(buf).digest('hex') }
  }
  catch (e) {
    if (e instanceof BadImage) throw e
    console.error('[photo]', (e as Error).message)
    throw new BadImage('decode')
  }
})
