/** Đọc ZIP ngay trên máy người dùng. Chỉ nạp mục lục, từng tệp tới lượt mới lấy ra. */
export interface ZipEntry { path: string, size: number, packed: number, method: number, at: number }
const bytes = async (f: Blob, from: number, to: number) => new DataView(await f.slice(from, to).arrayBuffer())

export async function readZip(file: Blob): Promise<ZipEntry[]> {
  const from = Math.max(0, file.size - 65_557), tail = await bytes(file, from, file.size)
  let p = tail.byteLength - 22
  while (p >= 0 && tail.getUint32(p, true) !== 0x06054B50) p--
  if (p < 0) throw new Error('zip')
  let count = tail.getUint16(p + 10, true), len = tail.getUint32(p + 12, true), start = tail.getUint32(p + 16, true)
  if (p >= 20 && tail.getUint32(p - 20, true) === 0x07064B50) { // ZIP64: tệp trên 4GB hoặc trên 65.535 mục
    const at = Number(tail.getBigUint64(p - 12, true)), z = await bytes(file, at, at + 56)
    if (z.byteLength < 56 || z.getUint32(0, true) !== 0x06064B50) throw new Error('zip')
    count = Number(z.getBigUint64(32, true)); len = Number(z.getBigUint64(40, true)); start = Number(z.getBigUint64(48, true))
  }
  const d = await bytes(file, start, start + len), out: ZipEntry[] = [], text = new TextDecoder()
  for (let i = 0, q = 0; i < count; i++) {
    if (q + 46 > d.byteLength || d.getUint32(q, true) !== 0x02014B50) throw new Error('zip')
    const n = d.getUint16(q + 28, true), x = d.getUint16(q + 30, true), c = d.getUint16(q + 32, true)
    const e: ZipEntry = { path: text.decode(new Uint8Array(d.buffer, q + 46, n)), method: d.getUint16(q + 10, true), packed: d.getUint32(q + 20, true), size: d.getUint32(q + 24, true), at: d.getUint32(q + 42, true) }
    for (let r = q + 46 + n, end = r + x; r + 4 <= end; r += 4 + d.getUint16(r + 2, true)) {
      if (d.getUint16(r, true) !== 1) continue
      let v = r + 4
      for (const k of ['size', 'packed', 'at'] as const) if (e[k] === 0xFFFFFFFF) { e[k] = Number(d.getBigUint64(v, true)); v += 8 }
    }
    if (!e.path.endsWith('/')) out.push(e)
    q += 46 + n + x + c
  }
  return out
}

export async function unzip(file: Blob, e: ZipEntry): Promise<Blob> {
  const h = await bytes(file, e.at, e.at + 30)
  if (h.byteLength < 30 || h.getUint32(0, true) !== 0x04034B50) throw new Error('zip')
  const from = e.at + 30 + h.getUint16(26, true) + h.getUint16(28, true), raw = file.slice(from, from + e.packed)
  if (e.method === 0) return raw
  if (e.method !== 8) throw new Error('zip')
  return new Response(raw.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob()
}
