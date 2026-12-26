import { z } from 'zod'
import type { Comment } from '#shared/types/api'

const Body = z.object({ text: z.string().trim().min(1).max(1000) })
export default defineEventHandler(async (event): Promise<Comment> => {
  const s = await requireMember(event), id = uuid(getRouterParam(event, 'id')), b = await readValidatedBody(event, v => Body.safeParse(v))
  if (!b.success) throw fail(422, 'bad_form')
  await getMemory(s, id)
  const r = await s.db.from('comments').insert({ memory_id: id, author: s.userId, body: b.data.text }).select('id, body, created_at').single()
  if (r.error?.code === '42501') throw fail(404, 'not_found') // tấm vừa vào thùng rác
  const c = must(r)
  return { id: c.id, by: s.people.find(p => p.userId === s.userId)!.slot, text: c.body, at: c.created_at }
})
