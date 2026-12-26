import type { H3Event } from 'h3'
import { Readable } from 'node:stream'
import { crc32 } from 'node:zlib'

/** Ghi ZIP theo dòng, không nén (ảnh và video vốn đã nén), không giữ gì trong bộ nhớ ngoài mục lục */
export interface Packed { path: string, size: number, date: string | null, open: () => Promise<AsyncIterable<Uint8Array>> }
const BIG = 0xFFFFFFFF
const nameLen = (f: Packed) => Buffer.byteLength(f.path)

/** Biết trước dung lượng để trình duyệt hiện được phần trăm, và phát hiện tệp tải dở */
export function zipSize(files: Packed[]) {
  let at = 0, index = 0
  for (const f of files) { index += 46 + nameLen(f) + (at >= BIG ? 12 : 0); at += 46 + nameLen(f) + f.size }
  return at + index + (at + index >= BIG || files.length >= 0xFFFF ? 76 : 0) + 22
}
function stamp(date: string | null) {
  const [y, m, d, h, i, s] = (date ?? '1980-01-01T00:00:00').split(/\D/).map(Number) as [number, number, number, number, number, number]
  return y < 1980 ? [0, 33] as const : [(h << 11) | (i << 5) | (s >> 1), ((y - 1980) << 9) | (m << 5) | d] as const
}
export async function* zip(files: Packed[]) {
  const index: Buffer[] = []
  let at = 0
  for (const f of files) {
    const name = Buffer.from(f.path), [time, day] = stamp(f.date), h = Buffer.alloc(30)
    h.writeUInt32LE(0x04034B50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0808, 6); h.writeUInt16LE(time, 10); h.writeUInt16LE(day, 12); h.writeUInt16LE(name.length, 26)
    yield h; yield name
    let crc = 0, size = 0
    for await (const c of await f.open()) { crc = crc32(c, crc); size += c.length; yield c }
    if (size !== f.size) throw new Error(`zip: ${f.path} dài ${size}, đáng ra ${f.size}`) // thà hỏng rõ ràng còn hơn thiếu ảnh mà không ai biết
    const t = Buffer.alloc(16)
    t.writeUInt32LE(0x08074B50, 0); t.writeUInt32LE(crc, 4); t.writeUInt32LE(size, 8); t.writeUInt32LE(size, 12)
    yield t
    const far = at >= BIG, c = Buffer.alloc(46), x = Buffer.alloc(far ? 12 : 0)
    c.writeUInt32LE(0x02014B50, 0); c.writeUInt16LE(far ? 45 : 20, 4); c.writeUInt16LE(far ? 45 : 20, 6); c.writeUInt16LE(0x0808, 8); c.writeUInt16LE(time, 12); c.writeUInt16LE(day, 14)
    c.writeUInt32LE(crc, 16); c.writeUInt32LE(size, 20); c.writeUInt32LE(size, 24); c.writeUInt16LE(name.length, 28); c.writeUInt16LE(x.length, 30); c.writeUInt32LE(Math.min(at, BIG), 42)
    if (far) { x.writeUInt16LE(1, 0); x.writeUInt16LE(8, 2); x.writeBigUInt64LE(BigInt(at), 4) }
    index.push(c, name, x)
    at += 46 + name.length + size
  }
  const dir = Buffer.concat(index), n = files.length, end = Buffer.alloc(22)
  yield dir
  if (at + dir.length >= BIG || n >= 0xFFFF) {
    const z = Buffer.alloc(76)
    z.writeUInt32LE(0x06064B50, 0); z.writeBigUInt64LE(44n, 4); z.writeUInt16LE(45, 12); z.writeUInt16LE(45, 14); z.writeBigUInt64LE(BigInt(n), 24); z.writeBigUInt64LE(BigInt(n), 32); z.writeBigUInt64LE(BigInt(dir.length), 40); z.writeBigUInt64LE(BigInt(at), 48)
    z.writeUInt32LE(0x07064B50, 56); z.writeBigUInt64LE(BigInt(at + dir.length), 64); z.writeUInt32LE(1, 72)
    yield z
  }
  end.writeUInt32LE(0x06054B50, 0); end.writeUInt16LE(Math.min(n, 0xFFFF), 8); end.writeUInt16LE(Math.min(n, 0xFFFF), 10); end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(Math.min(at, BIG), 16)
  yield end
}

/** Tên tệp mở được trên mọi hệ điều hành */
export const safeName = (v: string) => [...v.normalize('NFC')].map(c => /[\\/:*?"<>|]/.test(c) || c < ' ' ? '_' : c).join('').replace(/^\.+/, '_').slice(-120) || 'anh'
/** Trùng tên thì thêm _2, _3 trước đuôi tệp */
export function uniquePaths() {
  const used = new Set<string>()
  return (dir: string, name: string) => {
    let path = `${dir}/${name}`
    for (let n = 2; used.has(path.toLowerCase()); n++) path = `${dir}/${name.replace(/(\.[^.]*)?$/, `_${n}$1`)}`
    used.add(path.toLowerCase())
    return path
  }
}
export const packText = (path: string, text: string, date: string | null = null): Packed => {
  const b = Buffer.from(text)
  return { path, size: b.length, date, open: async () => (async function* () { yield b })() }
}
/** Hỏi kho trước khi gửi byte đầu tiên: tệp mất thì kê ra, còn kho đang lỗi thì báo lỗi chứ không coi là mất */
export const lostFiles = (keys: string[]) => absent(keys).catch((e) => { console.error('[export]', e.message); throw fail(502, 'storage') })
/** Tờ kê nằm ngay đầu gói */
export const lostNote = (unit: string, lines: string[], where: string) => packText('THIEU-TEP.txt', [`Gói này thiếu ${lines.length} ${unit}: lúc tải gói, web không tìm thấy tệp gốc trong kho. Những ${unit} khác vẫn đủ.`, `Thông tin của ${unit} thiếu vẫn còn trong ${where}. Nếu hai đứa có bản sao lưu riêng, hãy tìm tệp trong đó.`, '', ...lines.map(l => `- ${l}`), ''].join('\r\n'))
/** Chảy thẳng từ kho qua đây, không ghi tạm ra đĩa */
export function sendZip(event: H3Event, name: string, files: Packed[]) {
  setHeaders(event, { 'content-type': 'application/zip', 'content-length': zipSize(files), 'content-disposition': `attachment; filename="${name}"`, 'cache-control': 'private, no-store' })
  const out = Readable.from(zip(files), { objectMode: false, highWaterMark: 1 << 20 })
  // Đã báo trước dung lượng nên hỏng giữa chừng thì cắt kết nối: trình duyệt báo tải lỗi, không treo và không giao gói thiếu
  out.on('error', (e) => { console.error('[export]', e.message); event.node.res.destroy() })
  event.node.res.on('close', () => out.destroy()) // người dùng hủy tải thì thôi đọc kho
  return sendStream(event, out)
}
