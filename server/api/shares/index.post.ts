import { z } from 'zod'

const Body = z.object({ ids: z.array(z.uuid()).min(1).max(500), title: z.string().trim().min(1).max(80), days: z.union([z.literal(1), z.literal(7), z.literal(30)]) })
export default defineEventHandler(async (event) => {
  const s = await requireMember(event), b = await readValidatedBody(event, v => Body.safeParse(v))
  if (!b.success) throw fail(422, 'bad_form')
  return { token: must(await s.db.rpc('create_share', { ids: b.data.ids, name: b.data.title, days: b.data.days })) as string }
})
