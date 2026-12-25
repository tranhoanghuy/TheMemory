// Tạo ảnh mẫu cho prototype: public/samples/*.webp và app/data/samples.json
// Có ảnh trong design/samples thì dùng ảnh đó, không thì tải ảnh miễn phí từ picsum.photos (nguồn Unsplash).
import { mkdir, readdir, readFile, writeFile, rm } from 'node:fs/promises'
import { extname, join } from 'node:path'
import sharp from 'sharp'

const PICKS = [
  [1015, 3, 2], [1016, 3, 2], [1036, 2, 3], [1039, 3, 2], [10, 3, 1], [28, 2, 3],
  [15, 3, 2], [29, 3, 2], [57, 1, 1], [1018, 3, 2], [1043, 2, 3], [164, 3, 2],
  [225, 4, 3], [237, 1, 1], [292, 3, 2], [429, 2, 3], [431, 3, 2], [1082, 3, 2],
]
const OUT = 'public/samples'
const SRC = 'design/samples'
const IMG = new Set(['.jpg', '.jpeg', '.png', '.webp', '.avif'])

async function sources() {
  const own = (await readdir(SRC).catch(() => [])).filter(f => IMG.has(extname(f).toLowerCase())).sort()
  if (own.length) return own.slice(0, 60).map(f => ({ credit: null, load: () => readFile(join(SRC, f)) }))
  return PICKS.map(([id, a, b]) => ({
    load: async () => {
      const k = 2000 / Math.max(a, b)
      const r = await fetch(`https://picsum.photos/id/${id}/${Math.round(a * k)}/${Math.round(b * k)}`)
      if (!r.ok) throw new Error(`picsum ${id}: ${r.status}`)
      return Buffer.from(await r.arrayBuffer())
    },
    info: () => fetch(`https://picsum.photos/id/${id}/info`).then(r => r.json()),
  }))
}

await rm(OUT, { recursive: true, force: true })
await mkdir(OUT, { recursive: true })
await mkdir('app/data', { recursive: true })
const list = await Promise.all((await sources()).map(async (s, i) => {
  const name = String(i + 1).padStart(2, '0')
  const base = sharp(await s.load()).rotate() // xoay theo EXIF; sharp bỏ metadata khi xuất
  const buf = await base.toBuffer()
  const hi = await sharp(buf).resize(2000, 2000, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 80 }).toFile(`${OUT}/${name}-hi.webp`)
  const thumb = await sharp(buf).resize(640, 640, { fit: 'inside' }).webp({ quality: 70 }).toFile(`${OUT}/${name}-sm.webp`)
  const tiny = await sharp(buf).resize(12, 12, { fit: 'inside' }).webp({ quality: 40 }).toBuffer()
  const info = s.info ? await s.info() : null
  return { name, w: hi.width, h: hi.height, kb: Math.round(thumb.size / 1024), hiKb: Math.round(hi.size / 1024),
    blur: `data:image/webp;base64,${tiny.toString('base64')}`, credit: info ? { author: info.author, url: info.url } : null }
}))
await writeFile('app/data/samples.json', JSON.stringify(list, null, 1))
console.log(list.map(x => `${x.name} ${x.w}x${x.h} thumb ${x.kb}KB hi ${x.hiKb}KB ${x.credit?.author ?? ''}`).join('\n'))
