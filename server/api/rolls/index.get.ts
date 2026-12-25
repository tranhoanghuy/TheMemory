import type { RollInfo } from '#shared/types/api'

/** Cuộn phim đang chờ mở, chỉ lộ số tấm và người thêm */
export default defineEventHandler(async (event): Promise<RollInfo[]> => {
  const s = await requireMember(event), slot = (u: string | null) => s.people.find(p => p.userId === u)?.slot ?? null
  const rows = must(await s.db.rpc('my_rolls')) as { id: string, author: string, total: number, opens_at: string, opened_by: string | null, early: boolean }[]
  return rows.map(r => ({ id: r.id, by: slot(r.author) ?? 0, total: Number(r.total), day: new Date(Date.parse(r.opens_at) + 7 * 3600e3).toISOString().slice(0, 10), ready: Date.parse(r.opens_at) <= Date.now(), openedBy: slot(r.opened_by), early: r.early }))
})
