import { z } from 'zod'
import type { RecallChange } from '#shared/types/api'

const ids = z.array(z.uuid()).min(1).max(500)
/** Chuyển cuộn thì làm trọn trong một giao dịch: chia lượt mà đứt giữa chừng, bấm lại sẽ sinh thêm một cuộn cùng tên */
const MOVE_MAX = 20000
const Body = z.discriminatedUnion('do', [
  z.object({ do: z.literal('delete'), ids }), z.object({ do: z.literal('restore'), ids }), z.object({ do: z.literal('purge'), ids }),
  z.object({ do: z.literal('place'), ids, place: z.string().trim().max(120) }),
  z.object({ do: z.literal('date'), ids, date: z.iso.date().refine(d => d >= '1900-01-01') }),
  z.object({ do: z.literal('back'), was: z.object({
    items: z.array(z.object({ id: z.uuid(), reel: z.uuid().nullable(), place: z.string().max(120).nullable(), place_from: z.enum(['gps', 'user']).nullable(), taken_at: z.string().max(40).nullable(), taken_from: z.string().max(20).nullable() })).min(1).max(MOVE_MAX),
    reels: z.array(z.object({ id: z.uuid(), kind: z.enum(['auto', 'undated']), title: z.string().max(80).nullable(), pinned: z.boolean(), by_hand: z.boolean(), cover: z.uuid().nullable().optional() })).max(MOVE_MAX + 1),
  }) }),
  z.object({ do: z.literal('recall'), ids, recall: z.boolean() }),
  z.object({ do: z.literal('move'), ids: z.array(z.uuid()).min(1).max(MOVE_MAX), reel: z.uuid().optional(), title: z.string().trim().max(80).optional() }),
])
/** Sửa nhiều tấm một lần. RLS vẫn lọc: mã của người khác lọt vào danh sách cũng không có tác dụng. */
export default defineEventHandler(async (event) => {
  const s = await requireMember(event), r = await readValidatedBody(event, v => Body.safeParse(v))
  if (!r.success) throw fail(422, 'bad_form')
  const b = r.data
  if (b.do === 'back') return { count: must(await s.db.rpc('put_back', { was: b.was })) as number }
  // was: để hoàn tác, trình duyệt giữ và gửi lại nguyên vẹn
  const was = b.do === 'move' || b.do === 'place' || b.do === 'date' ? must(await s.db.rpc('before_edit', { ids: b.ids, target: b.do === 'move' ? b.reel ?? null : null })) : undefined
  if (b.do === 'date') return { count: must(await s.db.rpc('set_day', { ids: b.ids, new_day: b.date })) as number, was }
  if (b.do === 'place') return { count: must(await s.db.rpc('set_place', { ids: b.ids, new_place: b.place })) as number, was }
  if (b.do === 'move') return { was, reelId: must(await s.db.rpc('move_to_reel', { ids: b.ids, target: b.reel ?? null, new_title: b.title ?? null })) as string }
  if (b.do === 'recall') return must(await s.db.rpc('set_recall', { ids: b.ids, wanted: b.recall })) as RecallChange
  if (b.do === 'purge') return purge(s.coupleId, b.ids)
  if (b.do === 'restore') { // từng tấm một: tấm nào đã có bản y hệt trong kho thì để lại thùng rác
    let count = 0, purging = 0
    for (const id of b.ids) {
      const x = await s.db.from('memories').update({ deleted_at: null }).eq('id', id).select('id')
      if (!x.error) count += x.data.length
      else if (x.error.code === '23514') purging++ // đang xóa hẳn: database giữ lại
      else if (x.error.code !== '23505') must(x)
    }
    return { count, purging }
  }
  const deleted_at = new Date().toISOString()
  return { count: (await inParts(b.ids, async part => must(await s.db.from('memories').update({ deleted_at }).in('id', part).select('id')))).length }
})
