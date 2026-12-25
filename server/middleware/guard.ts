// Chặn trang lạ gửi yêu cầu thay người dùng (CSRF), và không cho cache dữ liệu riêng tư
export default defineEventHandler((event) => {
  if (!event.path.startsWith('/api/')) return
  setHeader(event, 'cache-control', 'private, no-store')
  if (event.method === 'GET' || event.method === 'HEAD') return
  const origin = getHeader(event, 'origin')
  if (origin && (!URL.canParse(origin) || new URL(origin).host !== getRequestHost(event, { xForwardedHost: true }))) throw fail(403, 'bad_origin')
})
