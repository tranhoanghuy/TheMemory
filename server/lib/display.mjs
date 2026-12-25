// Cách tạo bản hiển thị. Máy chủ và lệnh khôi phục dùng chung tệp này, để ảnh dựng lại giống hệt ảnh lúc tải lên.
import decodeHeic from 'heic-decode'
import sharp from 'sharp'

const MAX_PIXELS = 120e6

/** Mở ảnh gốc, xoay đúng hướng chụp. Quá nhiều điểm ảnh thì ném lỗi 'pixels'. */
export async function openImage(buf, mime) {
  if (mime !== 'image/heic') return sharp(buf, { limitInputPixels: MAX_PIXELS }).rotate().flatten({ background: '#ffffff' })
  const raw = await decodeHeic({ buffer: new Uint8Array(buf) }) // libheif tự xoay theo hướng chụp
  if (raw.width * raw.height > MAX_PIXELS) throw new Error('pixels')
  return sharp(Buffer.from(raw.data.buffer, raw.data.byteOffset, raw.data.byteLength), { raw: { width: raw.width, height: raw.height, channels: 4 } }).removeAlpha()
}
/** hi để xem, sm để bày; cả hai không mang EXIF hay GPS */
export async function displays(base) {
  const hi = await base.resize(2048, 2048, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 82 }).toBuffer({ resolveWithObject: true })
  const sm = await sharp(hi.data).resize(640, 640, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 70 }).toBuffer()
  return { hi: hi.data, sm, width: hi.info.width, height: hi.info.height }
}

/** Ghép khung hình thành một đoạn phim. Video ngang thì phim chạy dọc và ngược lại, để đoạn phim luôn vừa ô cửa slide. shape: tỉ lệ video khi không có khung nào. */
export async function filmStrip(frames, shape = { width: 16, height: 9 }) {
  const first = frames[0] ? await sharp(frames[0], { limitInputPixels: 20e6 }).metadata() : shape
  const tall = first.width >= first.height // phim chạy dọc
  const long = 640, r = Math.min(2.4, Math.max(first.width / first.height, first.height / first.width))
  const fw = tall ? Math.round(long * 1.2) : Math.round(long * 1.2 / r), fh = tall ? Math.round(fw / r) : Math.round(long * 1.2)
  const gap = 14, band = 74, n = 3
  const w = tall ? fw + band * 2 : n * fw + (n + 1) * gap, h = tall ? n * fh + (n + 1) * gap : fh + band * 2
  const along = tall ? h : w, holes = []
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
