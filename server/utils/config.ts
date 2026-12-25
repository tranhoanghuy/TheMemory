const KEYS = ['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'S3_ENDPOINT', 'S3_REGION', 'S3_BUCKET', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY'] as const
type Config = Record<typeof KEYS[number], string>

/** Lỗi có mã để giao diện chọn câu chữ; không lộ chi tiết nội bộ */
export const fail = (statusCode: number, code: string) => createError({ statusCode, statusMessage: code, data: { code } })

let cached: Config | undefined
export function config(): Config {
  if (cached) return cached
  const missing = KEYS.filter(k => !process.env[k])
  if (missing.length) {
    console.error(`Thiếu cấu hình: ${missing.join(', ')}. Xem .env.example.`)
    throw fail(503, 'not_configured')
  }
  return cached = Object.fromEntries(KEYS.map(k => [k, process.env[k]!])) as Config
}
