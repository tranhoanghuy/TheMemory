/** Hình dạng dữ liệu đi giữa máy chủ và trình duyệt */
export interface Note { by: 0 | 1, text: string }
/** Dấu bút sáp: thích lắm, đáng nhớ, buồn cười, ôi trời */
export type MarkKind = 'love' | 'star' | 'laugh' | 'wow'
export interface Mark { by: 0 | 1, mark: MarkKind }
export interface Comment { id: string, by: 0 | 1, text: string, at: string }
export interface Memory {
  id: string
  w: number, h: number
  sm: string, hi: string, blur: string
  /** "2024-03-14T17:20:00", giờ địa phương lúc chụp; null là chưa rõ ngày */
  date: string | null
  place: string | null
  alt: string | null
  by: 0 | 1
  notes: Note[]
  favorite: boolean
  marks?: Mark[]
  /** Số lời bình luận */
  talk?: number
  /** Có thì đây là video; w, h, sm, hi là của đoạn phim ghép từ vài khung hình */
  video?: { url: string, seconds: number | null } | null
  credit?: { author: string, url: string } | null
}
export interface Person { slot: 0 | 1, name: string }
export interface Me {
  signedIn: boolean, email?: string, suggestedName?: string, slot?: 0 | 1, people?: Person[]
  /** Số thư đã tới ngày mà mình chưa mở */
  letters?: number
  /** Ngày quen nhau, và hôm nay là ngày thứ mấy (chính ngày quen là ngày thứ 1, theo giờ Việt Nam). null: chưa nhập */
  since?: string | null, day?: number | null
}
/** Việc người kia làm từ lần mình xem trước. until: mốc của lượt hỏi này. photos, wrote là tổng; added, notes chỉ là vài mục mới nhất. */
export interface NewsItem { memory: Memory, reelId: string | null }
export interface News { by: 0 | 1, until: string, joined: boolean, photos: number, wrote: number, talked: number, marked: number, added: NewsItem[], notes: (NewsItem & { text: string })[], comments: (NewsItem & { text: string })[], marks: (NewsItem & { mark: MarkKind })[] }
export interface ReelInfo { id: string, kind: 'auto' | 'undated', title: string | null, pinned: boolean, total: number, videos: number, first: string | null, last: string | null, place: string | null, cover?: string }
export type ReelReason = 'pinned' | 'this_day' | 'latest' | 'chosen'
export interface ReelDay { day: string | null, total: number }
export interface Trip { reel: ReelInfo, days: ReelDay[] }
/** picked: cuộn dài hơn sức chứa của bàn nên chỉ bày tấm tiêu biểu */
export interface ReelPage { reel: ReelInfo | null, reason: ReelReason, days: ReelDay[], day: string | null, picked: boolean, from: number, total: number, items: Memory[] }
export interface LetterInfo { id: string, by: 0 | 1, opensOn: string, days: number, opened: boolean }
export interface LetterList { draft: { text: string, opensOn: string | null } | null, items: LetterInfo[] }
export interface Letter { id: string, by: 0 | 1, opensOn: string, sealedOn: string, kind: 'text' | 'audio' | 'video', text: string | null, url: string | null }
/** Cuộn chờ tráng. day là ngày mở, openedBy khác null là người kia đã mở */
export interface RollInfo { id: string, by: 0 | 1, total: number, day: string, ready: boolean, openedBy: 0 | 1 | null, early: boolean }
export interface ShareInfo { id: string, title: string, by: 0 | 1, total: number, days: number }
export interface SharedPage { title: string, by: string, days: number, total: number, items: (Pick<Memory, 'id' | 'w' | 'h' | 'blur' | 'date' | 'sm' | 'hi'> & { film: boolean })[] }
/** Dung lượng bản gốc, tính bằng byte. year null là chưa rõ ngày. */
export interface Usage { photo: number, video: number, limit: number, years: { year: number | null, total: number, bytes: number }[]
  /** Thư theo mắt của chính mình: đã mở, tới ngày mà chưa mở, chưa tới ngày */
  letters: { opened: number, unopened: number, sealed: number } }
/** ids: những tấm thật sự đổi, để hoàn tác. waiting: số tấm chờ tráng bị bỏ qua. */
export interface RecallChange { ids: string[], count: number, waiting: number }
export interface Recall { memory: Memory, reelId: string, years: number }
export interface UploadTicket { id: string, partSize: number, done: number[], duplicateOf?: undefined }
export interface DuplicateTicket { duplicateOf: string }
export interface UploadResult { memory?: Memory, reelId?: string | null, duplicateOf?: string }
/** Chuyến đã lên lịch mà chưa có tấm nào. wait: còn mấy ngày nữa đi; 0 là đang đi; số âm là đã về mà chưa thêm ảnh. */
export interface Plan { id: string, title: string, starts: string, ends: string, wait: number }
/** Hai người chụp gần như cùng lúc. a trước b, cách nhau gap giây. */
export interface Side { a: Memory, b: Memory, gap: number }
/** Lần khác ở cùng nơi. nth, times: chuyến đang xem là lần thứ mấy trên bao nhiêu lần. */
export interface Echo { nth: number, times: number, other: ReelInfo, here: Memory[], there: Memory[] }
/** pick null: kho mới có một người. theirs chỉ có khi mình đã chọn. */
export interface TripMore { pick: { mine: Memory | null, done: boolean, theirs: Memory | null } | null, sides: Side[], echo: Echo | null, plan: Plan | null }
