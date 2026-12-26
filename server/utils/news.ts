import type { H3Event } from 'h3'

/**
 * Mốc "đã xem tới đâu" nằm trong cookie của chính máy này, không ghi vào database:
 * không ai, kể cả người kia, biết mình mở web lúc nào. Cookie do máy chủ đặt nên Safari không xóa sau 7 ngày như localStorage.
 */
const nameOf = (userId: string) => `news-${userId.slice(0, 8)}`
export function newsMark(event: H3Event, userId: string) {
  const v = getCookie(event, nameOf(userId))
  return v && !Number.isNaN(Date.parse(v)) && Date.parse(v) <= Date.now() ? new Date(v).toISOString() : null
}
export function setNewsMark(event: H3Event, userId: string, at: string) {
  setCookie(event, nameOf(userId), at, { httpOnly: true, sameSite: 'lax', secure: getRequestProtocol(event, { xForwardedProto: true }) === 'https', path: '/', maxAge: 400 * 86400 })
}
