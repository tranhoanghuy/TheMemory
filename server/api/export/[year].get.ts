import { Readable } from 'node:stream'

const safe = (v: string) => [...v.normalize('NFC')].map(c => /[\\/:*?"<>|]/.test(c) || c < ' ' ? '_' : c).join('').replace(/^\.+/, '_').slice(-120) || 'anh'
interface Row { id: string, file_name: string, bytes: number, taken_at: string | null, place: string | null, alt: string | null, favorite: boolean, kind: string, uploaded_by: string, notes: { author: string, body: string }[], reel_items: { reels: { title: string | null } | null }[] }

/** Tải bản gốc của một năm, kể cả tấm đang chờ tráng (nên đọc bằng quyền máy chủ, tự lọc theo kho): năm/tháng/tệp, kèm ghi chú dạng JSON. Chảy thẳng từ kho qua đây, không ghi tạm ra đĩa. */
export default defineEventHandler(async (event) => {
  const s = await requireMember(event), y = getRouterParam(event, 'year')!, none = y === 'chua-ro-ngay'
  if (!none && !/^\d{4}$/.test(y)) throw fail(404, 'not_found')
  const rows: Row[] = []
  for (let from = 0; ; from += 500) {
    const q = adminDb().from('memories').select('id, file_name, bytes, taken_at, place, alt, favorite, kind, uploaded_by, notes(author, body), reel_items(reels(title))').eq('couple_id', s.coupleId).eq('status', 'ready').is('deleted_at', null)
    const page = must(await (none ? q.is('taken_at', null) : q.gte('taken_at', `${y}-01-01`).lt('taken_at', `${Number(y) + 1}-01-01`)).order('taken_at').order('id').range(from, from + 499)) as unknown as Row[]
    rows.push(...page)
    if (page.length < 500) break
  }
  if (!rows.length) throw fail(404, 'not_found')
  const used = new Set<string>(), nameOf = (u: string) => s.people.find(p => p.userId === u)?.name ?? ''
  const files: Packed[] = [], notes: unknown[] = []
  for (const r of rows) {
    const dir = r.taken_at ? `${y}/${r.taken_at.slice(5, 7)}` : y, name = `${r.taken_at ? `${r.taken_at.slice(0, 10)}_` : ''}${safe(r.file_name)}`
    let path = `${dir}/${name}`
    for (let n = 2; used.has(path.toLowerCase()); n++) path = `${dir}/${name.replace(/(\.[^.]*)?$/, `_${n}$1`)}`
    used.add(path.toLowerCase())
    files.push({ path, size: Number(r.bytes), date: r.taken_at, open: () => getStream(originalKey(s.coupleId, r.id)) })
    notes.push({ tep: path, ngay: r.taken_at, noi: r.place, trong_anh: r.alt, yeu_thich: r.favorite, nguoi_them: nameOf(r.uploaded_by), cuon: r.reel_items[0]?.reels?.title ?? null, ghi_chu: r.notes.map(n => ({ nguoi_viet: nameOf(n.author), loi: n.body })) })
  }
  const json = Buffer.from(JSON.stringify(notes, null, 2))
  files.unshift({ path: `${y}/ghi-chu.json`, size: json.length, date: null, open: async () => (async function* () { yield json })() })
  setHeaders(event, { 'content-type': 'application/zip', 'content-length': zipSize(files), 'content-disposition': `attachment; filename="ky-niem-${y}.zip"` })
  const out = Readable.from(zip(files), { objectMode: false, highWaterMark: 1 << 20 })
  out.on('error', e => console.error('[export]', e.message))
  event.node.res.on('close', () => out.destroy()) // người dùng hủy tải thì thôi đọc kho
  return sendStream(event, out)
})
