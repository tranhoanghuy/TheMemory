import type { Memory } from '#shared/types/api'

/** Tấm phim cho Kho phim: một đoạn của cuộn (reel), kết quả tìm và lọc, thùng rác (trash), hoặc những tấm không gợi lại (hidden) */
export default defineEventHandler(async (event): Promise<{ items: (Memory & { deleted?: string, purging?: boolean })[], total: number, purging?: number }> => {
  const s = await requireMember(event), q = getQuery(event)
  const from = Math.max(0, Math.floor(Number(q.from) || 0)), size = Math.min(120, Math.max(1, Math.floor(Number(q.size) || 60)))
  const wrap = async (rows: unknown[]) => Promise.all(rows.map(r => toMemory(r, s.people)))

  if (q.trash) {
    const r = await s.db.from('memories').select(`${MEMORY_COLS}, deleted_at, purging_at`, { count: 'exact' }).eq('status', 'ready').not('deleted_at', 'is', null).order('deleted_at', { ascending: false }).order('id').range(from, from + size - 1)
    const rows = must(r), half = await s.db.from('memories').select('id', { count: 'exact', head: true }).eq('status', 'ready').not('purging_at', 'is', null)
    ran(half)
    return { items: (await wrap(rows)).map((m, i) => ({ ...m, deleted: rows[i]!.deleted_at, purging: !!rows[i]!.purging_at })), total: r.count ?? 0, purging: half.count ?? 0 }
  }
  if (q.hidden) { // những tấm không gợi lại
    const r = await s.db.from('memories').select(MEMORY_COLS, { count: 'exact' }).eq('status', 'ready').is('deleted_at', null).eq('recall', false).order('taken_at', { ascending: false, nullsFirst: false }).order('id').range(from, from + size - 1)
    if (r.error?.code === 'PGRST103') return { items: [], total: r.count ?? 0 } // hỏi quá trang cuối
    return { items: await wrap(must(r)), total: r.count ?? 0 }
  }
  if (!q.reel) {
    const hits = must(await s.db.rpc('find_memories', {
      q: String(q.q ?? '').slice(0, 100), y: /^\d{4}$/.test(String(q.nam)) ? Number(q.nam) : null, k: ['photo', 'video'].includes(String(q.loai)) ? q.loai : null,
      who: q.ai === undefined ? null : s.people.find(p => p.slot === Number(q.ai))?.userId ?? null, fav: q.thich === '1', bare: q.trong === '1', size, skip: from,
    })) as { id: string, total: number }[]
    if (!hits.length) return { items: [], total: 0 }
    const rows = must(await s.db.from('memories').select(MEMORY_COLS).in('id', hits.map(h => h.id))), at = new Map(rows.map(r => [r.id, r]))
    return { items: await wrap(hits.map(h => at.get(h.id)).filter(Boolean)), total: Number(hits[0]!.total) }
  }
  let list = s.db.from('memories').select(`${MEMORY_COLS}, reel_items!inner(reel_id)`).eq('reel_items.reel_id', uuid(q.reel)).eq('status', 'ready').is('deleted_at', null)
  if (q.ngay === 'chua-ro') list = list.is('taken_at', null)
  else if (/^\d{4}-\d\d-\d\d$/.test(String(q.ngay))) list = list.gte('taken_at', `${q.ngay}T00:00:00`).lte('taken_at', `${q.ngay}T23:59:59.999`)
  const rows = must(await list.order('taken_at', { nullsFirst: false }).order('created_at').order('id').range(from, from + size - 1))
  return { items: await wrap(rows), total: rows.length }
})
