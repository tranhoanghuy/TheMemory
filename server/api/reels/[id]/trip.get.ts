import type { ReelDay, ReelInfo, Trip } from '#shared/types/api'

/** Một cuộn, mở ra như tập ảnh: thông tin, bìa lớn và số tấm từng ngày. Ảnh thì tải dần theo ngày. */
export default defineEventHandler(async (event): Promise<Trip> => {
  const s = await requireMember(event), id = uuid(getRouterParam(event, 'id'))
  const [reels, days] = await Promise.all([s.db.rpc('reel_list'), s.db.rpc('reel_days', { r_id: id })])
  const reel = (must(reels) as ReelInfo[]).find(r => r.id === id)
  if (!reel) throw fail(404, 'not_found')
  return { reel: { ...reel, cover: await signView(sizeKey(s.coupleId, reel.cover!, 'hi')) }, days: must(days) as ReelDay[] }
})
