import type { H3Event } from 'h3'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createClient } from '@supabase/supabase-js'
import { createServerClient } from '@supabase/ssr'
import type { Person } from '#shared/types/api'

/** Database dưới danh nghĩa người đang đăng nhập: RLS luôn áp dụng */
export function userDb(event: H3Event): SupabaseClient {
  const c = config()
  return event.context.db ??= createServerClient(c.SUPABASE_URL, c.SUPABASE_ANON_KEY, {
    cookieOptions: { httpOnly: true, sameSite: 'lax', secure: getRequestProtocol(event, { xForwardedProto: true }) === 'https', path: '/' },
    cookies: {
      getAll: () => Object.entries(parseCookies(event)).map(([name, value]) => ({ name, value })),
      setAll: (list) => { for (const { name, value, options } of list) setCookie(event, name, value, options as Parameters<typeof setCookie>[3]) },
    },
  }) as unknown as SupabaseClient
}

let admin: SupabaseClient | undefined
/** Bỏ qua RLS. Chỉ dùng cho luồng nạp tệp, sau khi đã kiểm tra thành viên. */
export function adminDb(): SupabaseClient {
  const c = config()
  return admin ??= createClient(c.SUPABASE_URL, c.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } })
}

export interface Session { db: SupabaseClient, userId: string, coupleId: string, slot: 0 | 1, people: (Person & { userId: string })[] }

export async function requireUser(event: H3Event) {
  const db = userDb(event)
  const { data } = await db.auth.getClaims()
  if (!data?.claims?.sub) throw fail(401, 'signed_out')
  return { db, userId: data.claims.sub }
}

export async function requireMember(event: H3Event): Promise<Session> {
  const { db, userId } = await requireUser(event)
  const people = must(await db.from('members').select('user_id, couple_id, slot, name').order('slot'))
  const me = people.find(p => p.user_id === userId)
  if (!me) throw await cutOff(db) ? fail(401, 'signed_out') : fail(403, 'no_couple')
  return { db, userId, coupleId: me.couple_id, slot: me.slot, people: people.map(p => ({ userId: p.user_id, slot: p.slot, name: p.name })) }
}

/** Lấy dữ liệu hoặc ném lỗi; lỗi database ghi vào log máy chủ, không trả ra ngoài */
export function must<T>(r: { data: T, error: { message: string, code?: string } | null }): NonNullable<T> {
  if (r.error) {
    if (/^(no_session|no_couple|full|bad_invite|already_member|empty_share|empty_roll)$/.test(r.error.message)) throw fail(409, r.error.message)
    console.error('[db]', r.error.code, r.error.message)
    throw fail(500, 'server')
  }
  if (r.data === null || r.data === undefined) throw fail(404, 'not_found')
  return r.data as NonNullable<T>
}
/** Gọi hàm không trả dữ liệu */
export function ran(r: { error: { message: string, code?: string } | null }) { must({ data: true, error: r.error }) }

export const uuid = (v: unknown) => {
  if (typeof v === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v)) return v
  throw fail(404, 'not_found')
}

/** Danh sách mã nằm trên địa chỉ gọi tới database, quá khoảng 200 mã là bị từ chối. Chia nhỏ rồi gộp kết quả. */
export async function inParts<T>(ids: string[], ask: (part: string[]) => Promise<T[]>) {
  const all: T[] = []
  for (let i = 0; i < ids.length; i += 100) all.push(...await ask(ids.slice(i, i + 100)))
  return all
}
