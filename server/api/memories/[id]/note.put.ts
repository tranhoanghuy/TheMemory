import { z } from 'zod'

const Body = z.object({ text: z.string().trim().max(4000) })
export default defineEventHandler(async (event) => {
  const s = await requireMember(event), id = uuid(getRouterParam(event, 'id')), b = await readValidatedBody(event, v => Body.safeParse(v))
  if (!b.success) throw fail(422, 'bad_form')
  await getMemory(s, id) // không phải kỷ niệm của hai người thì dừng ở đây
  if (!b.data.text) ran(await s.db.from('notes').delete().eq('memory_id', id).eq('author', s.userId))
  else {
    const up = must(await s.db.from('notes').update({ body: b.data.text, updated_at: new Date().toISOString() }).eq('memory_id', id).eq('author', s.userId).select('memory_id'))
    if (!up.length) ran(await s.db.from('notes').insert({ memory_id: id, author: s.userId, body: b.data.text }))
  }
  return getMemory(s, id)
})
