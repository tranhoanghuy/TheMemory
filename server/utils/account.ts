import type { H3Event } from 'h3'
import { z } from 'zod'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createClient } from '@supabase/supabase-js'

export const Email = z.email().max(254)
/** Mật khẩu mới, dùng chung cho đăng ký, đặt lại và đổi */
export const NewPassword = z.string().min(8).max(72)
/** Supabase chỉ nhận 72 byte, mà một chữ có dấu chiếm 2 tới 3 byte */
export function fits(password: string) { if (Buffer.byteLength(password) > 72) throw fail(422, 'long_password') }

/** Kết nối dùng một lần, không đụng tới cookie của trình duyệt */
export function looseDb(): SupabaseClient {
  const c = config()
  return createClient(c.SUPABASE_URL, c.SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } })
}

/** Địa chỉ người gọi. Header X-Forwarded-For ai cũng tự điền được, nên chỉ tin khi biết chắc có proxy đứng trước, và chỉ lấy mục cuối do proxy đó ghi. */
export const caller = (event: H3Event) => (process.env.TRUST_PROXY === '1' && getHeader(event, 'x-forwarded-for')?.split(',').at(-1)?.trim()) || event.node.req.socket.remoteAddress || '?'

const hits = new Map<string, number[]>()
/** Ghi một lần thử; trả true khi đã quá max lần trong khoảng ms */
// shortcut: đếm trong bộ nhớ nên khởi động lại là quên; chuyển vào database khi chạy nhiều máy chủ
export function tooMany(key: string, max: number, ms: number) {
  const now = Date.now(), recent = (hits.get(key) ?? []).filter(t => now - t < ms)
  if (hits.size > 10000) for (const [k, l] of hits) if (now - l.at(-1)! > 36e5) hits.delete(k)
  if (recent.length >= max) return true
  recent.push(now); hits.set(key, recent)
  return false
}

/** Token còn hạn nhưng phiên đã bị cắt: đổi mật khẩu hoặc đăng xuất mọi thiết bị ở máy khác */
export async function cutOff(db: SupabaseClient) {
  const { error } = await db.auth.getUser()
  return !!error && (error.status ?? 500) < 500
}
