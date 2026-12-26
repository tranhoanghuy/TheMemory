import { z } from 'zod'

const Body = z.object({ name: z.string().trim().min(1).max(40), invite: z.string().regex(/^[0-9a-f]{48}$/).optional() })
export default defineEventHandler(async (event) => {
  const { db } = await requireUser(event), b = await readValidatedBody(event, v => Body.safeParse(v))
  if (!b.success) throw fail(422, 'bad_form')
  if (await cutOff(db)) throw fail(401, 'signed_out')
  await join(db, b.data.name, b.data.invite)
  return { ok: true }
})
