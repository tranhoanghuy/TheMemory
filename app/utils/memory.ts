import type { Memory, ReelInfo } from '#shared/types/api'

/** Kỷ niệm đang nằm trên bàn, kèm số thứ tự in trên khung */
export type Slide = Memory & { no: number }

export function longDate(iso: string | null) {
  if (!iso) return 'Chưa rõ ngày'
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return `${d} tháng ${m}, ${y}`
}
export const caption = (m: Memory) => [longDate(m.date), m.place].filter(Boolean).join(', ')
export const altOf = (m: Memory) => m.alt ?? (m.place ? `Ảnh chụp ở ${m.place}` : 'Ảnh chưa có mô tả')

/** "14 đến 17 tháng 3, 2024"; chỉ nhắc lại tháng, năm khi khác nhau */
export function dateRange(a: string | null, b: string | null) {
  if (!a || !b) return 'Chưa rõ ngày'
  const [y1, m1, d1] = a.slice(0, 10).split('-').map(Number), [y2, m2, d2] = b.slice(0, 10).split('-').map(Number)
  if (y1 !== y2) return `${longDate(a)} đến ${longDate(b)}`
  if (m1 !== m2) return `${d1} tháng ${m1} đến ${longDate(b)}`
  return d1 === d2 ? longDate(a) : `${d1} đến ${longDate(b)}`
}
export const reelTitle = (r: Pick<ReelInfo, 'title' | 'kind' | 'place'>) => r.title ?? (r.kind === 'undated' ? 'Chưa rõ ngày' : r.place ?? 'Cuộn chưa đặt tên')

export const messages: Record<string, string> = {
  not_configured: 'Web chưa nối với nơi lưu ảnh. Người cài đặt cần điền tệp .env.',
  signed_out: 'Phiên đăng nhập đã hết. Hãy đăng nhập lại.',
  bad_login: 'Email hoặc mật khẩu chưa đúng.',
  email_not_confirmed: 'Email này chưa xác nhận. Mở thư xác nhận trong hộp thư rồi đăng nhập lại.',
  email_taken: 'Email này đã có tài khoản. Hãy đăng nhập.',
  weak_password: 'Mật khẩu dễ đoán quá. Thử một câu dài hơn.',
  slow_down: 'Thử nhiều lần quá. Đợi một phút rồi thử lại.',
  bad_invite: 'Lời mời này đã dùng hoặc hết hạn. Nhờ người ấy tạo lời mời mới.',
  already_member: 'Tài khoản này đã có kho kỷ niệm rồi.',
  full: 'Kho này đã đủ hai người.',
  bad_form: 'Có ô điền chưa đúng. Xem lại giúp nhé.',
  too_big: 'Ảnh lớn hơn 25MB.',
  bad_type: 'Chỉ nhận ảnh JPG, PNG, WebP hoặc HEIC.',
  video: 'Video chưa thêm được ở bản này.',
  bad_image: 'Tệp ảnh bị hỏng, không đọc được.',
  duplicate: 'Tấm y hệt đang có trên kho rồi.',
  not_found: 'Không tìm thấy. Có thể tấm này đã bị xóa.',
  storage: 'Kho ảnh chưa trả lời.',
}
export const codeOf = (e: unknown) => (e as { data?: { data?: { code?: string } } })?.data?.data?.code
export const say = (e: unknown) => messages[codeOf(e) ?? ''] ?? 'Chưa làm được. Kiểm tra mạng rồi thử lại.'
