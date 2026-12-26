import { z } from 'zod'
import type { TripMore } from '#shared/types/api'

const Body = z.object({ memory: z.uuid(), seen: z.boolean() })
/** Tấm của chuyến. Người kia chỉ biết là mình đã chọn, tới khi họ cũng chọn. */
export default defineEventHandler(async (event): Promise<TripMore['pick']> => {
  const s = await requireMember(event), id = uuid(getRouterParam(event, 'id')), b = await readValidatedBody(event, v => Body.safeParse(v))
  if (!b.success) throw fail(422, 'bad_form')
  if (s.people.length < 2) throw fail(409, 'alone')
  const got = must(await s.db.rpc('pick_for_trip', { r: id, m_id: b.data.memory, seen: b.data.seen })) as string
  if (got !== 'ok') throw fail(409, got === 'open' ? 'picks_open' : 'pick_changed')
  return tripPick(s, id)
})
