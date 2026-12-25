import { z } from 'zod'

const Body = z.object({ text: z.string().trim().max(20000), opensOn: z.iso.date().nullable() })
export default defineEventHandler(async (event) => {
  const s = await requireMember(event), b = await readValidatedBody(event, v => Body.safeParse(v))
  if (!b.success) throw fail(422, 'bad_letter')
  const { text, opensOn } = b.data, table = s.db.from('letter_drafts')
  ran(text ? await table.upsert({ author: s.userId, body: text, opens_on: opensOn, updated_at: new Date().toISOString() }) : await table.delete().eq('author', s.userId))
  return { ok: true }
})
