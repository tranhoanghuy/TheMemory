import type { MarkKind, News } from '#shared/types/api'

const SHOWN = 12
/** Người kia đã thêm hay viết gì từ lần mình xem trước. Lần đầu trên một máy thì chỉ đặt mốc, không kể chuyện cũ. */
export default defineEventHandler(async (event): Promise<News | null> => {
  const s = await requireMember(event), until = new Date().toISOString(), since = newsMark(event, s.userId)
  setNewsMark(event, s.userId, since ?? until)
  const other = s.people.find(p => p.userId !== s.userId)
  if (!since || !other) return null

  // ready_at: lúc tấm vào kho, không phải lúc bắt đầu gửi, nên video gửi cả buổi vẫn được báo.
  // Đi qua quyền đọc của chính mình, nên tấm đang chờ tráng không bị đếm hay lộ ra ở đây
  const [added, noted, said, drawn, who] = await Promise.all([
    s.db.from('memories').select(`${MEMORY_COLS}, reel_items(reel_id)`, { count: 'exact' }).eq('uploaded_by', other.userId).eq('status', 'ready').is('deleted_at', null).gt('ready_at', since).lte('ready_at', until).order('ready_at', { ascending: false }).order('id').limit(SHOWN),
    s.db.from('notes').select('memory_id, body, memories!inner(status, deleted_at)', { count: 'exact' }).eq('author', other.userId).gt('updated_at', since).lte('updated_at', until).eq('memories.status', 'ready').is('memories.deleted_at', null).order('updated_at', { ascending: false }).limit(SHOWN),
    s.db.from('comments').select('memory_id, body, memories!inner(status, deleted_at)', { count: 'exact' }).eq('author', other.userId).gt('created_at', since).lte('created_at', until).eq('memories.status', 'ready').is('memories.deleted_at', null).order('created_at', { ascending: false }).limit(SHOWN),
    s.db.from('marks').select('memory_id, mark, memories!inner(status, deleted_at)', { count: 'exact' }).eq('author', other.userId).gt('updated_at', since).lte('updated_at', until).eq('memories.status', 'ready').is('memories.deleted_at', null).order('updated_at', { ascending: false }).limit(SHOWN),
    s.db.from('members').select('joined_at').eq('user_id', other.userId).gt('joined_at', since).maybeSingle(),
  ])
  if (who.error) throw fail(500, 'server')
  const photos = must(added), notes = must(noted), comments = must(said), marks = must(drawn), talked = said.count ?? comments.length, marked = drawn.count ?? marks.length, total = added.count ?? photos.length, wrote = noted.count ?? notes.length
  if (!total && !wrote && !talked && !marked && !who.data) return null

  const ids = [...new Set([...notes, ...comments, ...marks].map(n => n.memory_id))]
  const about = ids.length ? must(await s.db.from('memories').select(`${MEMORY_COLS}, reel_items(reel_id)`).in('id', ids)) : []
  const show = async (r: (typeof photos)[number]) => ({ memory: await toMemory(r, s.people), reelId: (r.reel_items as { reel_id: string }[])[0]?.reel_id ?? null })
  const on = async <T extends { memory_id: string }, X>(rows: T[], extra: (r: T) => X) => (await Promise.all(rows.map(async (n) => { const m = about.find(a => a.id === n.memory_id); return m ? { ...await show(m), ...extra(n) } : null }))).filter(n => n !== null)
  return {
    by: other.slot, until, joined: !!who.data, photos: total, wrote, talked, marked,
    added: await Promise.all(photos.map(show)),
    notes: await on(notes, n => ({ text: n.body as string })), comments: await on(comments, n => ({ text: n.body as string })), marks: await on(marks, n => ({ mark: n.mark as MarkKind })),
  }
})
