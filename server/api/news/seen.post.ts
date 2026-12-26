import { z } from 'zod'

/** Đã xem tới đây. Dùng mốc của lượt hỏi, để thứ vừa tới trong lúc đang xem không bị bỏ qua. */
const Body = z.object({ until: z.iso.datetime() })
export default defineEventHandler(async (event) => {
  const s = await requireMember(event), b = await readValidatedBody(event, v => Body.safeParse(v))
  if (!b.success || Date.parse(b.data.until) > Date.now()) throw fail(422, 'bad_form')
  const was = newsMark(event, s.userId)
  if (!was || was < b.data.until) setNewsMark(event, s.userId, b.data.until)
  return { ok: true }
})
