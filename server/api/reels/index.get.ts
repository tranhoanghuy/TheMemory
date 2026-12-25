import type { ReelInfo } from '#shared/types/api'

export default defineEventHandler(async (event): Promise<ReelInfo[]> => {
  const s = await requireMember(event)
  const rows = must(await s.db.rpc('reel_list')) as ReelInfo[]
  return Promise.all(rows.map(async r => ({ ...r, cover: await signView(sizeKey(s.coupleId, r.cover!, 'sm')) })))
})
