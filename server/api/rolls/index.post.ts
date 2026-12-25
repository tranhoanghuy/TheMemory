import { z } from 'zod'

const Body = z.object({ ids: z.array(z.uuid()).min(1).max(5000) })
/** Cất những tấm vừa thêm tới 8 giờ sáng hôm sau. Giờ mở do máy chủ định. */
export default defineEventHandler(async (event) => {
  const s = await requireMember(event), b = await readValidatedBody(event, v => Body.safeParse(v))
  if (!b.success) throw fail(422, 'bad_form')
  return { id: must(await s.db.rpc('hold_roll', { ids: b.data.ids })) as string }
})
