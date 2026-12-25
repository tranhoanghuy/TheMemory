import { z } from 'zod'

export const letterKey = (couple: string, id: string) => `${couple}/thu/${id}`
// shortcut: ngày mở tính theo giờ Việt Nam, thêm múi giờ cho từng thư khi một trong hai người sống ở nước khác
export const today = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10)
export const daysTo = (day: string) => Math.round((Date.parse(day) - Date.parse(today())) / 864e5)
/** Ngày có thật, từ ngày mai tới 30 năm sau */
export const OpensOn = z.iso.date().refine(d => daysTo(d) >= 1 && daysTo(d) <= 10958)
export const LetterText = z.string().trim().min(1).max(20000)
