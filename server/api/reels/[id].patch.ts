import { z } from 'zod'

const Body = z.object({ title: z.string().trim().max(80).optional(), pinned: z.boolean().optional() })
export default defineEventHandler(async (event) => {
  const s = await requireMember(event), id = uuid(getRouterParam(event, 'id')), b = await readValidatedBody(event, v => Body.safeParse(v))
  if (!b.success || !Object.keys(b.data).length) throw fail(422, 'bad_form')
  const { title, pinned } = b.data
  if (pinned) ran(await s.db.from('reels').update({ pinned: false }).eq('pinned', true)) // chỉ ghim một cuộn
  must(await s.db.from('reels').update({ ...(title === undefined ? {} : { title: title || null }), ...(pinned === undefined ? {} : { pinned }) }).eq('id', id).select('id').maybeSingle())
  return { ok: true }
})
