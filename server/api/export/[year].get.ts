interface Row { id: string, file_name: string, bytes: number, taken_at: string | null, place: string | null, alt: string | null, favorite: boolean, kind: string, uploaded_by: string, notes: { author: string, body: string }[], comments: { author: string, body: string, created_at: string }[], marks: { author: string, mark: string }[], reel_items: { reels: { title: string | null } | null }[] }

const MARKS: Record<string, string> = { love: 'Thích lắm', star: 'Đáng nhớ', laugh: 'Buồn cười', wow: 'Ôi trời' }
/** Tải bản gốc của một năm, kể cả tấm đang chờ tráng (nên đọc bằng quyền máy chủ, tự lọc theo kho): năm/tháng/tệp, kèm ghi chú dạng JSON. Chảy thẳng từ kho qua đây, không ghi tạm ra đĩa. */
export default defineEventHandler(async (event) => {
  const s = await requireMember(event), y = getRouterParam(event, 'year')!, none = y === 'chua-ro-ngay'
  if (!none && !/^\d{4}$/.test(y)) throw fail(404, 'not_found')
  const rows: Row[] = []
  for (let from = 0; ; from += 500) {
    const q = adminDb().from('memories').select('id, file_name, bytes, taken_at, place, alt, favorite, kind, uploaded_by, notes(author, body), comments(author, body, created_at), marks(author, mark), reel_items(reels(title))').eq('couple_id', s.coupleId).eq('status', 'ready').is('deleted_at', null)
    const page = must(await (none ? q.is('taken_at', null) : q.gte('taken_at', `${y}-01-01`).lt('taken_at', `${Number(y) + 1}-01-01`)).order('taken_at').order('id').range(from, from + 499)) as unknown as Row[]
    rows.push(...page)
    if (page.length < 500) break
  }
  if (!rows.length) throw fail(404, 'not_found')
  const unique = uniquePaths(), nameOf = (u: string) => s.people.find(p => p.userId === u)?.name ?? ''
  const lost = await lostFiles(rows.map(r => originalKey(s.coupleId, r.id))), missing: string[] = [], files: Packed[] = [], notes: unknown[] = []
  for (const r of rows) {
    const dir = r.taken_at ? `${y}/${r.taken_at.slice(5, 7)}` : y, name = `${r.taken_at ? `${r.taken_at.slice(0, 10)}_` : ''}${safeName(r.file_name)}`
    const gone = lost.has(originalKey(s.coupleId, r.id)), path = gone ? null : unique(dir, name)
    if (!path) missing.push([r.file_name, r.taken_at?.slice(0, 10).split('-').reverse().join('/'), r.place].filter(Boolean).join(', '))
    else files.push({ path, size: Number(r.bytes), date: r.taken_at, open: () => getStream(originalKey(s.coupleId, r.id)) })
    notes.push({ tep: path, ...(gone ? { thieu_tep: true, ten_goc: r.file_name } : {}), ngay: r.taken_at, noi: r.place, trong_anh: r.alt, yeu_thich: r.favorite, nguoi_them: nameOf(r.uploaded_by), cuon: r.reel_items[0]?.reels?.title ?? null, ghi_chu: r.notes.map(n => ({ nguoi_viet: nameOf(n.author), loi: n.body })),
      binh_luan: r.comments.toSorted((a, b) => a.created_at.localeCompare(b.created_at)).map(n => ({ nguoi_viet: nameOf(n.author), luc: n.created_at, loi: n.body })), dau: r.marks.map(n => ({ nguoi_danh: nameOf(n.author), dau: MARKS[n.mark] ?? n.mark })) })
  }
  files.unshift(packText(`${y}/ghi-chu.json`, JSON.stringify(notes, null, 2)))
  if (missing.length) files.unshift(lostNote('tấm', missing, `${y}/ghi-chu.json`))
  return sendZip(event, `ky-niem-${y}${missing.length ? `-thieu-${missing.length}-tam` : ''}.zip`, files)
})
