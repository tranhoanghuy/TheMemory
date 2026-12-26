import type { TripMore } from '#shared/types/api'

/** Phần kể thêm của một chuyến, tải sau ảnh: tấm mỗi người chọn, những lúc cả hai cùng chụp, lần khác ở nơi này */
export default defineEventHandler(async (event): Promise<TripMore> => {
  const s = await requireMember(event), id = uuid(getRouterParam(event, 'id'))
  must(await s.db.from('reels').select('id').eq('id', id).maybeSingle())
  const [pick, sides, echo, plan] = await Promise.all([tripPick(s, id), tripSides(s, id), tripEcho(s, id), tripPlan(s, id)])
  return { pick, sides, echo, plan }
})
