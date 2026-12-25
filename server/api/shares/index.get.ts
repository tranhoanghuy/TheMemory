import type { ShareInfo } from '#shared/types/api'

/** Những link còn hạn */
export default defineEventHandler(async (event): Promise<ShareInfo[]> => {
  const s = await requireMember(event)
  const rows = must(await s.db.from('shares').select('id, title, created_by, expires_at, share_items(count)').gt('expires_at', new Date().toISOString()).order('created_at', { ascending: false }))
  return rows.map(r => ({ id: r.id, title: r.title, by: s.people.find(p => p.userId === r.created_by)!.slot, total: r.share_items[0]?.count ?? 0, days: Math.ceil((Date.parse(r.expires_at) - Date.now()) / 864e5) }))
})
