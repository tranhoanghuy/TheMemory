import type { Memory, ReelInfo } from '#shared/types/api'

/** Kỷ niệm đang nằm trên bàn, kèm số thứ tự in trên khung */
export type Slide = Memory & { no: number, film?: boolean } // film: khách chỉ được xem vài khung hình của video

export function longDate(iso: string | null) {
  if (!iso) return 'Chưa rõ ngày'
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return `${d} tháng ${m}, ${y}`
}
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
export const sizeText = (n: number) => { const [v, u] = n >= 1e9 ? [n / 1e9, 'GB'] : n >= 1e6 || !n ? [n / 1e6, 'MB'] : [n / 1e3, 'KB']; return `${v.toLocaleString('vi-VN', { maximumFractionDigits: v < 10 ? 1 : 0 })} ${u}` }
/** "77 ảnh, 3 video" */
export const countOf = (r: Pick<ReelInfo, 'total' | 'videos'>) => r.videos ? [r.total - r.videos && `${r.total - r.videos} ảnh`, `${r.videos} video`].filter(Boolean).join(', ') : `${r.total} tấm`
export const caption = (m: Memory) => [m.video && (m.video.seconds ? `Video ${clock(m.video.seconds)}` : 'Video'), longDate(m.date), m.place].filter(Boolean).join(', ')
/** Chữ ngắn trên khung ở điện thoại: "18/10", thêm nơi chụp khi khác tên cuộn */
export function shortCaption(m: Memory, title: string) {
  const day = m.date ? `${Number(m.date.slice(8, 10))}/${Number(m.date.slice(5, 7))}` : '', place = m.place && !title.includes(m.place) ? m.place : ''
  const t = [m.video && 'Video', day, place].filter(Boolean).join(', ')
  return t.length > 24 ? `${t.slice(0, 23).trimEnd()}…` : t
}
export const altOf = (m: Memory) => m.alt ?? (m.video ? (m.place ? `Video quay ở ${m.place}` : 'Video chưa có mô tả') : m.place ? `Ảnh chụp ở ${m.place}` : 'Ảnh chưa có mô tả')

/** "14 đến 17 tháng 3, 2024"; chỉ nhắc lại tháng, năm khi khác nhau */
export function dateRange(a: string | null, b: string | null) {
  if (!a || !b) return 'Chưa rõ ngày'
  const [y1, m1, d1] = a.slice(0, 10).split('-').map(Number), [y2, m2, d2] = b.slice(0, 10).split('-').map(Number)
  if (y1 !== y2) return `${longDate(a)} đến ${longDate(b)}`
  if (m1 !== m2) return `${d1} tháng ${m1} đến ${longDate(b)}`
  return d1 === d2 ? longDate(a) : `${d1} đến ${longDate(b)}`
}
/** "40 giây", "3 phút" */
export const gapText = (s: number) => s < 60 ? `${s} giây` : `${Math.round(s / 60)} phút`
/** Ngày viết gọn để làm tên cuộn: "1 đến 4/6/2025" */
export function shortRange(a: string | null, b: string | null) {
  if (!a || !b) return 'Chưa rõ ngày'
  const [y1, m1, d1] = a.slice(0, 10).split('-').map(Number), [y2, m2, d2] = b.slice(0, 10).split('-').map(Number), end = `${d2}/${m2}/${y2}`
  return y1 !== y2 ? `${d1}/${m1}/${y1} đến ${end}` : m1 !== m2 ? `${d1}/${m1} đến ${end}` : d1 !== d2 ? `${d1} đến ${end}` : end
}
type Named = Pick<ReelInfo, 'title' | 'kind' | 'place' | 'first' | 'last'>
/** Cuộn chưa đặt tên và chưa rõ nơi chụp thì gọi bằng ngày */
export const reelTitle = (r: Named) => r.title ?? (r.kind === 'undated' ? 'Chưa rõ ngày' : r.place ?? shortRange(r.first, r.last))
/** Ngày để ghi kèm tên; để trống khi tên đã là ngày */
export const reelWhen = (r: Named) => r.kind === 'undated' || !(r.title ?? r.place) ? '' : dateRange(r.first, r.last)

export const messages: Record<string, string> = {
  not_configured: 'Web chưa nối với nơi lưu ảnh. Người cài đặt cần điền tệp .env.',
  signed_out: 'Phiên đăng nhập đã hết. Hãy đăng nhập lại.',
  bad_login: 'Email hoặc mật khẩu chưa đúng.',
  email_not_confirmed: 'Email này chưa xác nhận. Mở thư xác nhận trong hộp thư rồi đăng nhập lại.',
  email_taken: 'Email này đã có tài khoản. Hãy đăng nhập.',
  weak_password: 'Mật khẩu dễ đoán quá. Thử một câu dài hơn.',
  long_password: 'Mật khẩu dài quá. Chữ có dấu chiếm nhiều chỗ hơn, bớt vài chữ giúp nhé.',
  same_password: 'Mật khẩu mới đang giống mật khẩu hiện tại. Chọn một câu khác.',
  bad_current: 'Mật khẩu hiện tại chưa đúng.',
  bad_link: 'Link này đã dùng hoặc đã quá một giờ. Xin link mới là được.',
  password_failed: 'Chưa đổi được mật khẩu. Đợi một lát rồi thử lại.',
  half_done: 'Mật khẩu đã đổi, nhưng chưa chắc các thiết bị khác đã bị đăng xuất. Hãy đăng nhập bằng mật khẩu mới, rồi bấm Đăng xuất mọi thiết bị trong Cài đặt.',
  logout_failed: 'Chưa đăng xuất được các thiết bị. Đợi một lát rồi thử lại.',
  asked_enough: 'Đã xin link nhiều lần rồi. Xem lại hộp thư và mục thư rác, hoặc đợi 15 phút rồi xin tiếp.',
  tried_enough: 'Thử nhiều lần quá. Đợi 15 phút rồi thử lại.',
  auth_down: 'Phần đăng nhập đang trục trặc. Đợi một lát rồi thử lại.',
  slow_down: 'Thử nhiều lần quá. Đợi một phút rồi thử lại.',
  invite_only: 'Kho này chỉ nhận người có lời mời. Nhờ người ấy gửi link mời cho bạn.',
  bad_invite: 'Lời mời này đã dùng hoặc hết hạn. Nhờ người ấy tạo lời mời mới.',
  already_member: 'Tài khoản này đã có kho kỷ niệm rồi.',
  full: 'Kho này đã đủ hai người.',
  bad_form: 'Có ô điền chưa đúng. Xem lại giúp nhé.',
  too_big: 'Tệp quá lớn. Ảnh tối đa 25MB, video tối đa 500MB.',
  bad_type: 'Chỉ nhận ảnh JPG, PNG, WebP, HEIC và video MP4, MOV.',
  bad_video: 'Tệp video bị hỏng hoặc chưa quay xong.',
  bad_zip: 'Tệp ZIP bị hỏng hoặc tải về chưa đủ. Tải lại từ Google rồi thử nhé.',
  gone: 'Không đọc được tệp này nữa. Hãy chọn lại.',
  bad_image: 'Tệp ảnh bị hỏng, không đọc được.',
  duplicate: 'Tấm y hệt đang có trên kho rồi.',
  not_found: 'Không tìm thấy. Có thể tấm này đã bị xóa.',
  empty_share: 'Những tấm này không còn trong kho nên chưa tạo được link.',
  empty_roll: 'Những tấm này không cất được nữa. Có thể đã bị xóa hoặc đã nằm trong một cuộn chờ.',
  share_over: 'Link này đã hết hạn hoặc đã được thu hồi. Hãy xin link mới.',
  purging: 'Tấm này đang được xóa hẳn nên không khôi phục được nữa.',
  bad_since: 'Ngày quen nhau phải là một ngày có thật, không muộn hơn hôm nay.',
  bad_letter: 'Thư cần có nội dung và một ngày mở từ ngày mai trở đi.',
  sealed: 'Thư này chưa tới ngày mở.',
  incomplete: 'Bản ghi chưa lên kho đủ. Hãy niêm phong lại.',
  bad_plan: 'Chuyến cần có tên, ngày về không trước ngày đi. Chuyến mới thì ngày về chưa qua.',
  alone: 'Đợi người ấy vào kho rồi hai người cùng chọn nhé.',
  pick_changed: 'Người ấy vừa chọn xong. Bấm lần nữa là hai tấm mở ngay, không đổi được nữa.',
  picks_open: 'Hai tấm đã mở rồi nên không đổi được nữa.',
  storage: 'Kho ảnh chưa trả lời.',
}
export const codeOf = (e: unknown) => (e as { data?: { data?: { code?: string } } })?.data?.data?.code
/** Có mã trả lời nghĩa là mạng vẫn thông, lỗi nằm ở máy chủ */
export const say = (e: unknown) => messages[codeOf(e) ?? ''] ?? ((e as { statusCode?: number })?.statusCode ? 'Máy chủ đang trục trặc. Đợi một lát rồi thử lại.' : 'Mất mạng giữa chừng. Kiểm tra mạng rồi thử lại.')
