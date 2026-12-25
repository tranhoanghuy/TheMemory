import { readZip, unzip } from './zip'

/** Ngày và nơi chụp mà Google Photos ghi ở tệp JSON bên cạnh ảnh */
export interface Hint { at: number | null, lat: number | null, lng: number | null }
export interface Item { name: string, path: string, size: number, key: string, get: () => Promise<Blob>, hint?: () => Promise<Hint | undefined>, file?: File }
export interface Loose { file: File, path: string }

const MEDIA = /\.(jpe?g|png|webp|hei[cf]|mp4|mov)$/i
const split = (p: string) => { const i = p.lastIndexOf('/') + 1; return [p.slice(0, i), p.slice(i)] as const }

/** Các tên JSON có thể có của một ảnh. Google cắt tên còn 46 ký tự và dời số "(1)" ra cuối. */
export function sidecars(name: string): string[] {
  const m = /^(.*?)(?:-(?:edited|đã chỉnh sửa))?(\(\d+\))?(\.[^.]+)$/.exec(name.normalize('NFC'))
  if (!m) return []
  const base = m[1]! + m[3]!, n = m[2] ?? '', full = `${base}.supplemental-metadata`, out = [`${name}.json`]
  for (let l = full.length; l >= Math.min(base.length, 46); l--) out.push(`${full.slice(0, l)}${n}.json`)
  return out
}
export function readHint(text: string): Hint | undefined {
  try {
    const j = JSON.parse(text), at = Number(j.photoTakenTime?.timestamp)
    const g = [j.geoData, j.geoDataExif].find(v => v && (v.latitude || v.longitude))
    return { at: Number.isFinite(at) && at !== 0 ? at : null, lat: g?.latitude ?? null, lng: g?.longitude ?? null }
  }
  catch { return undefined }
}

/** Trải ZIP và thư mục thành danh sách ảnh, video. JSON có thể nằm ở tệp ZIP khác với ảnh, nên gom hết rồi mới ghép. */
export async function gather(list: Loose[]) {
  const items: Item[] = [], broken: File[] = [], notes = new Map<string, () => Promise<Blob>>()
  let skipped = 0
  const note = (path: string, get: () => Promise<Blob>) => notes.set(path.normalize('NFC'), get)
  for (const { file, path } of list) {
    if (/\.json$/i.test(file.name)) note(path, async () => file)
    else if (/\.zip$/i.test(file.name)) {
      try {
        for (const e of await readZip(file)) {
          const get = () => unzip(file, e), name = split(e.path)[1]
          if (/\.json$/i.test(name)) note(e.path, get)
          else if (MEDIA.test(name) && !e.path.startsWith('__MACOSX/')) items.push({ name, path: e.path, size: e.size, key: `zip|${e.path}|${e.size}`.slice(-400), get })
          else skipped++
        }
      }
      catch { broken.push(file) }
    }
    else items.push({ name: file.name, path, size: file.size, key: `${file.name}|${file.size}|${file.lastModified}`, get: async () => file, file })
  }
  for (const i of items) {
    const [dir, name] = split(i.path), hit = notes.size ? sidecars(name).map(n => notes.get((dir + n).normalize('NFC'))).find(v => v) : undefined
    if (hit) i.hint = async () => readHint(await (await hit()).text())
  }
  return { items, broken, skipped }
}
