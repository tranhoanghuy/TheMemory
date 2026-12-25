import { z } from 'zod'

const Body = z.object({ since: z.iso.date().refine(d => d >= '1900-01-01' && daysTo(d) <= 0).nullable() })
/** Ngày quen nhau, dùng chung cho hai người. null là bỏ. */
export default defineEventHandler(async (event) => {
  const s = await requireMember(event), b = await readValidatedBody(event, v => Body.safeParse(v))
  if (!b.success) throw fail(422, 'bad_since')
  must(await s.db.from('couples').update({ together_since: b.data.since }).eq('id', s.coupleId).select('id').single())
  return { ok: true }
})
