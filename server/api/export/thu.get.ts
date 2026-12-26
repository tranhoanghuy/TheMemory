const TAIL: Record<string, string> = { 'audio/mp4': 'm4a', 'audio/webm': 'webm', 'video/mp4': 'mp4', 'video/webm': 'webm' }
const KIND: Record<string, string> = { text: 'thư viết', audio: 'ghi âm', video: 'video' }
/** Giờ Việt Nam, như lúc ghi trên hộp thư */
const local = (at: string) => new Date(Date.parse(at) + 7 * 3600e3).toISOString().slice(0, 19)

/**
 * Gói thư: chỉ những lá chính người đang tải đã mở, kể cả khi người kia đã mở nhiều hơn. Lá khác chỉ đếm.
 * Nội dung đọc bằng phiên của người dùng, nên thư chưa tới ngày thì chính database không trả. Tải gói không tính là mở thư.
 */
export default defineEventHandler(async (event) => {
  const s = await requireMember(event), count = await letterCount(s)
  const seen = new Map<string, string>(), rows: { id: string, author: string, kind: string, body: string | null, mime: string | null, bytes: number | null, opens_on: string, sealed_at: string }[] = []
  for (let from = 0; ; from += 500) {
    const page = must(await adminDb().from('letter_views').select('letter_id, opened_at').eq('user_id', s.userId).order('letter_id').range(from, from + 499))
    for (const v of page) seen.set(v.letter_id, v.opened_at)
    if (page.length < 500) break
  }
  for (let from = 0; seen.size; from += 500) {
    const page = must(await s.db.from('letters').select('id, author, kind, body, mime, bytes, opens_on, sealed_at').order('opens_on').order('id').range(from, from + 499))
    rows.push(...page.filter(r => seen.has(r.id)))
    if (page.length < 500) break
  }
  if (!rows.length) throw fail(404, 'not_found')

  const lost = await lostFiles(rows.filter(r => r.kind !== 'text').map(r => letterKey(s.coupleId, r.id))), missing: string[] = []
  const unique = uniquePaths(), files: Packed[] = [], list: unknown[] = []
  for (const r of rows) {
    const from = s.people.find(p => p.userId === r.author)?.name ?? '', text = r.kind === 'text'
    const gone = lost.has(letterKey(s.coupleId, r.id)), path = gone ? null : unique('thu', safeName(`${r.opens_on}_tu ${from}.${text ? 'txt' : TAIL[r.mime!] ?? 'bin'}`)), date = `${r.opens_on}T00:00:00`
    if (!path) missing.push(`Thư từ ${from}, ${KIND[r.kind]}, hẹn mở ${r.opens_on.split('-').reverse().join('/')}`)
    else files.push(text ? packText(path, r.body!, date) : { path, size: Number(r.bytes), date, open: () => getStream(letterKey(s.coupleId, r.id)) })
    list.push({ tep: path, ...(gone ? { thieu_tep: true } : {}), nguoi_viet: from, loai: KIND[r.kind], ngay_niem_phong: local(r.sealed_at).slice(0, 10), ngay_hen_mo: r.opens_on, luc_ban_mo: local(seen.get(r.id)!), ...(text ? { loi: r.body } : {}) })
  }
  files.unshift(packText('thu/thu.json', JSON.stringify({ cua: s.people.find(p => p.userId === s.userId)!.name, thu: list, khong_co_trong_goi: { toi_ngay_ma_ban_chua_mo: count.unopened, chua_toi_ngay: count.sealed } }, null, 2)))
  if (missing.length) files.unshift(lostNote('lá', missing, 'thu/thu.json'))
  return sendZip(event, `thu-hen-ngay${missing.length ? `-thieu-${missing.length}-la` : ''}.zip`, files)
})
