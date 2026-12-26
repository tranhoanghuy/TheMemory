import { z } from 'zod'

const Body = z.object({ token: z.string().regex(/^[\w-]{20,128}$/), password: NewPassword })
/** Đặt mật khẩu mới bằng mã trong email. Chỉ đường này tiêu mã; mở trang thì không. */
export default defineEventHandler(async (event) => {
  const b = await readValidatedBody(event, v => Body.safeParse(v))
  if (!b.success) throw fail(422, 'bad_form')
  fits(b.data.password)
  if (tooMany(`dat:${caller(event)}`, 20, 36e5)) throw fail(429, 'slow_down')
  const db = looseDb(), { data, error } = await db.auth.verifyOtp({ type: 'recovery', token_hash: b.data.token })
  if (error || !data.user?.email) throw error?.status === 429 ? fail(429, 'slow_down') : (error?.status ?? 500) < 500 ? fail(410, 'bad_link') : fail(503, 'auth_down')
  const { error: no } = await db.auth.updateUser({ password: b.data.password })
  if (no && no.code !== 'same_password') { // trùng mật khẩu cũ thì coi như nhớ ra rồi
    console.error('[auth] chưa đặt được mật khẩu', no.status, no.code)
    await db.auth.signOut({ scope: 'local' })
    // Mã trong email đã bị dùng mất, nên đưa mã khác cho chính người vừa chứng minh giữ email
    const again = await adminDb().auth.admin.generateLink({ type: 'recovery', email: data.user.email }), code = no.code === 'weak_password' ? 'weak_password' : 'password_failed'
    if (!again.data.properties) throw fail(410, 'bad_link')
    throw createError({ statusCode: 422, statusMessage: code, data: { code, token: again.data.properties.hashed_token } })
  }
  const { error: left } = await db.auth.signOut({ scope: 'global' })
  await userDb(event).auth.signOut({ scope: 'local' }) // máy này cũng đăng nhập lại từ đầu
  if (left) { console.error('[auth] chưa cắt được phiên cũ', left.status, left.code); throw fail(502, 'half_done') }
  return { ok: true }
})
