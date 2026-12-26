import { z } from 'zod'

const Body = z.object({ email: z.string().trim().toLowerCase().pipe(Email) })
/** Xin link đặt lại mật khẩu. Mọi email nhận cùng một câu trả lời, để không ai dò được email nào có tài khoản. */
export default defineEventHandler(async (event) => {
  const b = await readValidatedBody(event, v => Body.safeParse(v))
  if (!b.success) throw fail(422, 'bad_form')
  const { email } = b.data, c = config()
  // Đếm trước khi hỏi Supabase, nên giới hạn cũng như nhau với mọi email
  if (tooMany(`xin:${caller(event)}`, 20, 9e5) || tooMany(`xin:${email}`, 3, 9e5)) throw fail(429, 'asked_enough')
  const up = await fetch(`${c.SUPABASE_URL}/auth/v1/health`, { headers: { apikey: c.SUPABASE_ANON_KEY }, signal: AbortSignal.timeout(5000) }).catch(() => null)
  if (!up?.ok) throw fail(503, 'auth_down')
  // Không đợi gửi xong: email có tài khoản thì lâu hơn hẳn, và lỗi gửi chỉ xảy ra với email có tài khoản
  event.waitUntil(looseDb().auth.resetPasswordForEmail(email).then(({ error }) => { if (error) console.error('[mail] chưa gửi được link đặt lại mật khẩu', error.status, error.code ?? 'xem lại SMTP Settings trong Supabase') }, () => console.error('[mail] mất liên lạc với Supabase khi đang gửi link')))
  return { ok: true }
})
