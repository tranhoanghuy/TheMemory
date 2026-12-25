import { z } from 'zod'

const Body = z.object({
  date: z.string().regex(/^\d{4}-\d\d-\d\d(T\d\d:\d\d(:\d\d)?)?$/).refine(v => !Number.isNaN(Date.parse(v))).nullable().optional(),
  place: z.string().trim().max(120).optional(), alt: z.string().trim().max(300).optional(), deleted: z.boolean().optional(), favorite: z.boolean().optional(), recall: z.boolean().optional(),
})
export default defineEventHandler(async (event) => {
  const s = await requireMember(event), id = uuid(getRouterParam(event, 'id')), b = await readValidatedBody(event, v => Body.safeParse(v))
  if (!b.success) throw fail(422, 'bad_form')
  const { date, place, alt, deleted, favorite, recall } = b.data, set: Record<string, unknown> = {}
  if (date !== undefined) { set.taken_at = date; set.taken_from = date ? 'user' : null }
  if (place !== undefined) { set.place = place || null; set.place_from = place ? 'user' : null }
  if (alt !== undefined) set.alt = alt || null
  if (favorite !== undefined) set.favorite = favorite
  if (recall !== undefined) set.recall = recall
  if (deleted !== undefined) set.deleted_at = deleted ? new Date().toISOString() : null
  if (!Object.keys(set).length) throw fail(422, 'bad_form')
  const r = await s.db.from('memories').update(set).eq('id', id).eq('status', 'ready').select('id').maybeSingle()
  if (r.error?.code === '23505') throw fail(409, 'duplicate') // hoàn tác nhưng tấm y hệt đã được thêm lại
  if (r.error?.code === '23514' && deleted === false) throw fail(409, 'purging')
  must(r)
  if (date) must(await adminDb().rpc('file_into_reel', { m_id: id })) // tấm chưa rõ ngày nay đã có ngày: xếp đúng cuộn
  return getMemory(s, id)
})
