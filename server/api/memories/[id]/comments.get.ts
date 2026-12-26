import type { Comment } from '#shared/types/api'

const MOST = 300
/** Lời bình luận của một tấm, cũ trước mới sau. Quá dài thì lấy những lời gần đây nhất. */
export default defineEventHandler(async (event): Promise<Comment[]> => {
  const s = await requireMember(event), id = uuid(getRouterParam(event, 'id'))
  await getMemory(s, id)
  const rows = must(await s.db.from('comments').select('id, author, body, created_at').eq('memory_id', id).order('created_at', { ascending: false }).order('id').limit(MOST))
  return rows.reverse().map(r => ({ id: r.id, by: s.people.find(p => p.userId === r.author)?.slot ?? 0, text: r.body, at: r.created_at }))
})
