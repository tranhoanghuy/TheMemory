import type { Plan, ReelInfo } from '#shared/types/api'

/** Chuyến đã lên lịch mà chưa thấy tấm nào. Có tấm rồi thì nó là một chuyến như mọi chuyến khác. */
export default defineEventHandler(async (event): Promise<Plan[]> => {
  const s = await requireMember(event)
  const [plans, reels] = await Promise.all([s.db.from('plans').select(PLAN_COLS).order('starts').order('id'), s.db.rpc('reel_list')])
  const open = new Set((must(reels) as ReelInfo[]).map(r => r.id))
  return must(plans).filter(p => !open.has(p.id)).map(toPlan)
})
