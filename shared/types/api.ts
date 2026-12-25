/** Hình dạng dữ liệu đi giữa máy chủ và trình duyệt */
export interface Note { by: 0 | 1, text: string }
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
  /** Có thì đây là video; w, h, sm, hi là của đoạn phim ghép từ vài khung hình */
  video?: { url: string, seconds: number | null } | null
  credit?: { author: string, url: string } | null
}
export interface Person { slot: 0 | 1, name: string }
export interface Me { signedIn: boolean, email?: string, suggestedName?: string, slot?: 0 | 1, people?: Person[] }
export interface ReelInfo { id: string, kind: 'auto' | 'undated', title: string | null, pinned: boolean, total: number, videos: number, first: string | null, last: string | null, place: string | null, cover?: string }
export type ReelReason = 'pinned' | 'this_day' | 'latest' | 'chosen'
export interface ReelDay { day: string | null, total: number }
/** picked: cuộn dài hơn sức chứa của bàn nên chỉ bày tấm tiêu biểu */
export interface ReelPage { reel: ReelInfo | null, reason: ReelReason, days: ReelDay[], day: string | null, picked: boolean, from: number, total: number, items: Memory[] }
export interface UploadTicket { id: string, partSize: number, done: number[], duplicateOf?: undefined }
export interface DuplicateTicket { duplicateOf: string }
export interface UploadResult { memory?: Memory, reelId?: string | null, duplicateOf?: string }
