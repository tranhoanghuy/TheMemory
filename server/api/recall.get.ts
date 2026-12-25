import type { Recall } from '#shared/types/api'

/** Ngày này năm xưa: tối đa một tấm mỗi ngày */
export default defineEventHandler(async (event): Promise<Recall | null> => {
  const s = await requireMember(event), today = String(getQuery(event).today)
  if (!/^\d{4}-\d\d-\d\d$/.test(today) || Number.isNaN(Date.parse(today))) throw fail(422, 'bad_form')
  const hit = (must(await s.db.rpc('recall_of', { today })) as { id: string, reel_id: string }[])[0]
  if (!hit) return null
  const memory = await getMemory(s, hit.id)
  return { memory, reelId: hit.reel_id, years: Number(today.slice(0, 4)) - Number(memory.date!.slice(0, 4)) }
})
