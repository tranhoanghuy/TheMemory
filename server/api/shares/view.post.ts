import { createHash } from 'node:crypto'
import { z } from 'zod'
import type { SharedPage } from '#shared/types/api'

const Body = z.object({ token: z.string().regex(/^[0-9a-f]{48}$/), from: z.number().int().min(0).default(0) }), SIZE = 120
/**
 * Người ngoài xem, không cần đăng nhập. Chỉ trả bản hiển thị đã bỏ EXIF, kèm tên người gửi, không kèm ghi chú, nơi chụp hay tên tệp.
 * shortcut: video chỉ hiện dải phim, vì tệp gốc còn mang vị trí quay; mở phát khi có bản video đã gỡ vị trí.
 */
export default defineEventHandler(async (event): Promise<SharedPage> => {
  const b = await readValidatedBody(event, v => Body.safeParse(v))
  if (!b.success) throw fail(404, 'share_over')
  const db = adminDb(), hash = createHash('sha256').update(b.data.token).digest('hex')
  const { data: share, error } = await db.from('shares').select('id, title, expires_at, couple_id, created_by').eq('token_hash', hash).gt('expires_at', new Date().toISOString()).maybeSingle()
  if (error) must({ data: null, error })
  if (!share) throw fail(404, 'share_over')
  const r = await db.from('memories').select('id, couple_id, width, height, blur, taken_at, kind, share_items!inner(share_id)', { count: 'exact' })
    .eq('share_items.share_id', share.id).eq('status', 'ready').is('deleted_at', null).eq('waiting', false).order('taken_at', { nullsFirst: false }).order('created_at').order('id').range(b.data.from, b.data.from + SIZE - 1)
  const who = await db.from('members').select('name').eq('couple_id', share.couple_id).eq('user_id', share.created_by).maybeSingle()
  const items = await Promise.all(must(r).map(async (m, i) => ({
    id: String(b.data.from + i), w: m.width, h: m.height, blur: m.blur, date: m.taken_at, film: m.kind === 'video',
    sm: await signBrief(sizeKey(m.couple_id, m.id, 'sm')), hi: await signBrief(sizeKey(m.couple_id, m.id, 'hi')),
  })))
  return { title: share.title, by: who.data?.name ?? 'Chủ kho', days: Math.ceil((Date.parse(share.expires_at) - Date.now()) / 864e5), total: r.count ?? items.length, items }
})
