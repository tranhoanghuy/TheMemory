import { z } from 'zod'

/** Dấu bút sáp của mình trên một tấm; null là lau đi */
const Body = z.object({ mark: z.enum(['love', 'star', 'laugh', 'wow']).nullable() })
export default defineEventHandler(async (event) => {
  const s = await requireMember(event), id = uuid(getRouterParam(event, 'id')), b = await readValidatedBody(event, v => Body.safeParse(v))
  if (!b.success) throw fail(422, 'bad_form')
  await getMemory(s, id)
  const { mark } = b.data
  if (!mark) ran(await s.db.from('marks').delete().eq('memory_id', id).eq('author', s.userId))
  else {
    const set = async () => {
      const r = await s.db.from('marks').update({ mark, updated_at: new Date().toISOString() }).eq('memory_id', id).eq('author', s.userId).select('memory_id')
      if (r.error?.code === '42501') throw fail(404, 'not_found') // tấm vừa vào thùng rác
      return r
    }
    if (!must(await set()).length) {
      const r = await s.db.from('marks').insert({ memory_id: id, author: s.userId, mark })
      if (r.error?.code === '42501') throw fail(404, 'not_found')
      if (r.error?.code === '23505') must(await set()) // bấm hai lần liền nhau, lượt kia vừa ghi trước
      else ran(r)
    }
  }
  return getMemory(s, id)
})
