import type { LetterList } from '#shared/types/api'

/** Thư chưa tới ngày chỉ lộ người viết và ngày mở */
export default defineEventHandler(async (event): Promise<LetterList> => {
  const s = await requireMember(event)
  const [rows, draft] = await Promise.all([
    adminDb().from('letters').select('id, author, opens_on, opened_at').eq('couple_id', s.coupleId).not('sealed_at', 'is', null).order('opens_on').order('created_at'),
    s.db.from('letter_drafts').select('body, opens_on').maybeSingle(),
  ])
  if (draft.error) must(draft)
  return {
    draft: draft.data && { text: draft.data.body, opensOn: draft.data.opens_on },
    items: must(rows).map(r => ({ id: r.id, by: s.people.find(p => p.userId === r.author)!.slot, opensOn: r.opens_on, days: Math.max(0, daysTo(r.opens_on)), opened: !!r.opened_at })),
  }
})
