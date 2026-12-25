import type { Memory } from '#shared/types/api'

/** Kỷ niệm mở gần đây, cất trên máy để xem khi mất mạng. Đăng xuất là xóa. */
const NAME = 'recent', MAX = 60
type Kept = { at: number, m: Memory }
const has = () => typeof caches !== 'undefined' // chỉ có trên HTTPS và localhost
async function all(c: Cache) {
  const list = await Promise.all((await c.keys()).filter(k => k.url.endsWith('.json')).map(async k => await (await c.match(k))!.json() as Kept))
  return list.sort((a, b) => b.at - a.at)
}
export async function keepRecent(m: Memory, names: string[]) {
  if (!has()) return
  try {
    localStorage.setItem('names', JSON.stringify(names))
    const c = await caches.open(NAME), img = `/recent/${m.id}.webp`
    if (!await c.match(img)) { const r = await fetch(m.hi); if (!r.ok) return; await c.put(img, r) }
    await c.put(`/recent/${m.id}.json`, Response.json({ at: Date.now(), m: { ...m, video: null, alt: altOf(m) } }))
    for (const old of (await all(c)).slice(MAX)) await Promise.all([c.delete(`/recent/${old.m.id}.json`), c.delete(`/recent/${old.m.id}.webp`)])
  }
  catch { /* hết chỗ hoặc mất mạng: thôi không cất */ }
}
export async function recentSlides(): Promise<Slide[]> {
  if (!has()) return []
  const c = await caches.open(NAME)
  const list = await Promise.all((await all(c)).map(async ({ m }) => { const r = await c.match(`/recent/${m.id}.webp`); if (!r) return null; const src = URL.createObjectURL(await r.blob()); return { ...m, sm: src, hi: src } }))
  return list.filter(v => !!v).map((m, i) => ({ ...m, no: i + 1 }))
}
/** Đăng xuất: không để lại ảnh nào trên máy */
export const forgetRecent = async () => { try { localStorage.removeItem('names') } catch { /* chế độ riêng tư */ } if (has()) await Promise.all([caches.delete(NAME), caches.delete('inbox')]) }

/** Ảnh nhận từ nút Chia sẻ của điện thoại */
export async function takeInbox(): Promise<File[]> {
  if (!has() || !await caches.has('inbox')) return []
  const c = await caches.open('inbox'), out: File[] = []
  for (const k of await c.keys()) {
    const r = (await c.match(k))!
    out.push(new File([await r.blob()], decodeURIComponent(r.headers.get('x-name') ?? 'anh'), { lastModified: Number(r.headers.get('x-at')) || 0 }))
  }
  await caches.delete('inbox')
  return out
}
