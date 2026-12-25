import type { ReelDay, ReelInfo, ReelPage, ReelReason } from '#shared/types/api'

/**
 * Một cuộn để bày lên bàn. Không nêu id thì chọn cuộn gợi ý cho hôm nay.
 * Cả chuyến: nhiều hơn sức chứa của bàn thì chỉ lấy tấm tiêu biểu. Một ngày: lấy đủ, chia lượt bằng from.
 */
export default defineEventHandler(async (event): Promise<ReelPage> => {
  const s = await requireMember(event), q = getQuery(event)
  let id = q.id ? uuid(q.id) : null, reason: ReelReason = 'chosen'
  if (!id) {
    const today = /^\d{4}-\d\d-\d\d$/.test(String(q.today)) ? String(q.today) : new Date().toISOString().slice(0, 10)
    const pick = (must(await s.db.rpc('suggest_reel', { today })) as { id: string, reason: ReelReason }[])[0]
    if (!pick) return { reel: null, reason: 'latest', days: [], day: null, picked: false, from: 0, total: 0, items: [] }
    id = pick.id; reason = pick.reason
  }
  const [reels, dayRows] = await Promise.all([s.db.rpc('reel_list'), s.db.rpc('reel_days', { r_id: id })])
  const reel = (must(reels) as ReelInfo[]).find(r => r.id === id), days = must(dayRows) as ReelDay[]
  if (!reel) throw fail(404, 'not_found')

  const size = Math.min(TABLE_MAX, Math.max(1, Math.floor(Number(q.size) || TABLE_MAX)))
  const day = days.length > 1 ? days.find(d => d.day && d.day === q.day) ?? null : null
  const total = day ? day.total : reel.total
  const picked = !day && days.length > 1 && total > size
  const from = picked ? 0 : Math.min(Math.max(0, Math.floor(Number(q.from) || 0)), Math.floor((total - 1) / size) * size)

  let list = s.db.from('memories').select(`${MEMORY_COLS}, reel_items!inner(reel_id)`).eq('reel_items.reel_id', id).eq('status', 'ready').is('deleted_at', null)
  if (picked) list = list.in('id', (must(await s.db.rpc('reel_picks', { r_id: id, size })) as { id: string }[]).map(r => r.id))
  if (day) list = list.gte('taken_at', `${day.day}T00:00:00`).lte('taken_at', `${day.day}T23:59:59.999`)
  const rows = must(await list.order('taken_at', { nullsFirst: false }).order('created_at').order('id').range(from, from + size - 1))
  return { reel, reason, days, day: day?.day ?? null, picked, from, total, items: await Promise.all(rows.map(r => toMemory(r, s.people))) }
})
