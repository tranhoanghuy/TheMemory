export const MAX_IMAGE = 25 * 1024 * 1024
export const PART_SIZE = 5 * 1024 * 1024 // mức nhỏ nhất S3 và R2 cho phép
export const TABLE_MAX = 60
export const TABLE_MAX_PHONE = 20

/** Nhận dạng theo nội dung tệp, không tin phần đuôi */
export function sniff(b: Uint8Array): 'image/jpeg' | 'image/png' | 'image/webp' | 'image/heic' | null {
  const s = (i: number, n: number) => String.fromCharCode(...b.subarray(i, i + n))
  if (b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF) return 'image/jpeg'
  if (b[0] === 0x89 && s(1, 3) === 'PNG') return 'image/png'
  if (s(0, 4) === 'RIFF' && s(8, 4) === 'WEBP') return 'image/webp'
  if (s(4, 4) === 'ftyp' && /^(heic|heix|hevc|hevx|heim|heis|mif1|msf1)$/.test(s(8, 4))) return 'image/heic'
  return null
}
