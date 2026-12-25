import type { Memory } from '#shared/types/api'

/** Tấm phim cho Kho phim: một đoạn của cuộn (reel), kết quả tìm (q), hoặc thùng rác (trash) */
export default defineEventHandler(async (event): Promise<{ items: (Memory & { deleted?: string })[], total: number }> => {
  const s = await requireMember(event), q = getQuery(event)
  const from = Math.max(0, Math.floor(Number(q.from) || 0)), size = Math.min(120, Math.max(1, Math.floor(Number(q.size) || 60)))
  const wrap = async (rows: unknown[]) => Promise.all(rows.map(r => toMemory(r, s.people)))

  if (q.trash) {
    const r = await s.db.from('memories').select(`${MEMORY_COLS}, deleted_at`, { count: 'exact' }).eq('status', 'ready').not('deleted_at', 'is', null).order('deleted_at', { ascending: false }).order('id').range(from, from + size - 1)
    const rows = must(r)
    return { items: (await wrap(rows)).map((m, i) => ({ ...m, deleted: rows[i]!.deleted_at })), total: r.count ?? 0 }
  }
  if (typeof q.q === 'string') {
    const hits = must(await s.db.rpc('search_memories', { q: q.q.slice(0, 100), size, skip: from })) as { id: string, total: number }[]
    if (!hits.length) return { items: [], total: 0 }
    const rows = must(await s.db.from('memories').select(MEMORY_COLS).in('id', hits.map(h => h.id))), at = new Map(rows.map(r => [r.id, r]))
    return { items: await wrap(hits.map(h => at.get(h.id)).filter(Boolean)), total: Number(hits[0]!.total) }
  }
  const rows = must(await s.db.from('memories').select(`${MEMORY_COLS}, reel_items!inner(reel_id)`).eq('reel_items.reel_id', uuid(q.reel)).eq('status', 'ready').is('deleted_at', null)
    .order('taken_at', { nullsFirst: false }).order('created_at').order('id').range(from, from + size - 1))
  return { items: await wrap(rows), total: rows.length }
})
