import { z } from 'zod'

const Body = z.object({ email: Email, password: NewPassword, name: z.string().trim().min(1).max(40), invite: z.string().regex(/^[0-9a-f]{48}$/).optional() })
export default defineEventHandler(async (event) => {
  const b = await readValidatedBody(event, v => Body.safeParse(v))
  if (!b.success) throw fail(422, 'bad_form')
  const db = userDb(event), { email, password, name, invite } = b.data
  fits(password)
  needInvite(invite) // chặn trước khi tạo tài khoản
  if (invite && !(await db.rpc('invite_from', { token: invite })).data) throw fail(409, 'bad_invite')
  const { data, error } = await db.auth.signUp({ email, password, options: { data: { name } } })
  if (error) {
    if (error.code === 'user_already_exists' || error.code === 'email_exists') throw fail(409, 'email_taken')
    if (error.code === 'weak_password') throw fail(422, 'weak_password')
    if (error.status === 429) throw fail(429, 'slow_down')
    console.error('[auth]', error.code, error.message)
    throw fail(400, 'signup_failed')
  }
  if (!data.session) return { confirm: true } // Supabase đang bật xác nhận email
  await join(db, name, invite)
  return { confirm: false }
})
