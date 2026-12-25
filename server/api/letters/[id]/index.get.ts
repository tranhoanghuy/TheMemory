import type { Letter } from '#shared/types/api'

/** Đọc bằng phiên của người dùng: chưa tới ngày thì chính database không trả dòng nào */
export default defineEventHandler(async (event): Promise<Letter> => {
  const s = await requireMember(event), id = uuid(getRouterParam(event, 'id'))
  const { data: r, error } = await s.db.from('letters').select('id, author, kind, body, mime, opens_on, sealed_at').eq('id', id).maybeSingle()
  if (error) must({ data: null, error })
  if (!r) throw fail(404, 'sealed')
  ran(await adminDb().from('letter_views').upsert({ letter_id: id, user_id: s.userId }, { onConflict: 'letter_id,user_id', ignoreDuplicates: true }))
  return { id, by: s.people.find(p => p.userId === r.author)!.slot, opensOn: r.opens_on, sealedOn: new Date(Date.parse(r.sealed_at) + 7 * 3600e3).toISOString().slice(0, 10), kind: r.kind, text: r.body,
    url: r.kind === 'text' ? null : await signMedia(letterKey(s.coupleId, id), r.mime) }
})
