import { z } from 'zod'

const Body = z.object({ current: z.string().min(1).max(72), password: NewPassword })
/** Đổi mật khẩu khi đang đăng nhập. Máy này ở lại, các máy khác phải đăng nhập lại. */
export default defineEventHandler(async (event) => {
  const s = await requireMember(event), b = await readValidatedBody(event, v => Body.safeParse(v))
  if (!b.success) throw fail(422, 'bad_form')
  const { current, password } = b.data
  fits(password)
  if (tooMany(`doi:${s.userId}`, 5, 9e5)) throw fail(429, 'tried_enough')
  const { data } = await s.db.auth.getClaims()
  // Đăng nhập lại là cách kiểm mật khẩu hiện tại, và cho phiên mới để Supabase chịu đổi
  const { error } = await s.db.auth.signInWithPassword({ email: data!.claims.email as string, password: current })
  if (error) throw error.status === 429 ? fail(429, 'tried_enough') : (error.status ?? 500) < 500 ? fail(403, 'bad_current') : fail(503, 'auth_down')
  const { error: no } = await s.db.auth.updateUser({ password })
  if (no) {
    if (no.code === 'same_password' || no.code === 'weak_password') throw fail(422, no.code)
    console.error('[auth] chưa đổi được mật khẩu', no.status, no.code)
    throw fail(502, 'password_failed')
  }
  const { error: left } = await s.db.auth.signOut({ scope: 'others' })
  if (left) { console.error('[auth] chưa cắt được phiên cũ', left.status, left.code); throw fail(502, 'half_done') }
  return { ok: true }
})
