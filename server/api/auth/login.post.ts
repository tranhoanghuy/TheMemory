import { z } from 'zod'

const Body = z.object({ email: z.email().max(254), password: z.string().min(1).max(72) })
export default defineEventHandler(async (event) => {
  const b = await readValidatedBody(event, v => Body.safeParse(v))
  if (!b.success) throw fail(422, 'bad_form')
  const { error } = await userDb(event).auth.signInWithPassword(b.data)
  if (error) throw error.status === 429 ? fail(429, 'slow_down') : fail(401, error.code === 'email_not_confirmed' ? 'email_not_confirmed' : 'bad_login')
  return { ok: true }
})
