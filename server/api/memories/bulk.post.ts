import { z } from 'zod'

const ids = z.array(z.uuid()).min(1).max(500)
const Body = z.discriminatedUnion('do', [
  z.object({ do: z.literal('delete'), ids }), z.object({ do: z.literal('restore'), ids }), z.object({ do: z.literal('purge'), ids }),
  z.object({ do: z.literal('place'), ids, place: z.string().trim().max(120) }),
  z.object({ do: z.literal('move'), ids, reel: z.uuid().optional(), title: z.string().trim().max(80).optional() }),
])
/** Sửa nhiều tấm một lần. RLS vẫn lọc: mã của người khác lọt vào danh sách cũng không có tác dụng. */
export default defineEventHandler(async (event) => {
  const s = await requireMember(event), r = await readValidatedBody(event, v => Body.safeParse(v))
  if (!r.success) throw fail(422, 'bad_form')
  const b = r.data
  if (b.do === 'move') return { reelId: must(await s.db.rpc('move_to_reel', { ids: b.ids, target: b.reel ?? null, new_title: b.title ?? null })) as string }
  if (b.do === 'purge') return { count: await purge(s.coupleId, b.ids) }
  if (b.do === 'restore') { // từng tấm một: tấm nào đã có bản y hệt trong kho thì để lại thùng rác
    let count = 0
    for (const id of b.ids) {
      const x = await s.db.from('memories').update({ deleted_at: null }).eq('id', id).select('id')
      if (!x.error) count += x.data.length
      else if (x.error.code !== '23505') must(x)
    }
    return { count }
  }
  const set = b.do === 'delete' ? { deleted_at: new Date().toISOString() } : { place: b.place || null, place_from: b.place ? 'user' : null }
  return { count: must(await s.db.from('memories').update(set).in('id', b.ids).select('id')).length }
})
