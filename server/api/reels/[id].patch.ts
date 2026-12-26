import { z } from 'zod'

const Body = z.object({ title: z.string().trim().max(80).optional(), pinned: z.boolean().optional(), cover: z.uuid().optional() })
export default defineEventHandler(async (event) => {
  const s = await requireMember(event), id = uuid(getRouterParam(event, 'id')), b = await readValidatedBody(event, v => Body.safeParse(v))
  if (!b.success || !Object.keys(b.data).length) throw fail(422, 'bad_form')
  const { title, pinned, cover } = b.data
  if (cover) must(await s.db.from('reel_items').select('memory_id, memories!inner(id)').eq('reel_id', id).eq('memory_id', cover).eq('memories.status', 'ready').is('memories.deleted_at', null).maybeSingle()) // bìa phải là tấm đang nằm trong cuộn
  if (pinned) ran(await s.db.from('reels').update({ pinned: false }).eq('pinned', true)) // chỉ ghim một cuộn
  must(await s.db.from('reels').update({ ...(title === undefined ? {} : { title: title || null }), ...(pinned === undefined ? {} : { pinned }), ...(cover ? { cover } : {}) }).eq('id', id).select('id').maybeSingle())
  return { ok: true }
})
