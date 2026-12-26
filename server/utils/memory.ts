import type { MarkKind, Memory } from '#shared/types/api'

export const MEMORY_COLS = 'id, couple_id, uploaded_by, width, height, blur, taken_at, place, alt, favorite, kind, seconds, created_at, notes(author, body), marks(author, mark), comments(count)'
interface Row { id: string, couple_id: string, uploaded_by: string, width: number, height: number, blur: string, taken_at: string | null, place: string | null, alt: string | null, favorite: boolean, kind: 'photo' | 'video', seconds: number | null, notes?: { author: string, body: string }[], marks?: { author: string, mark: MarkKind }[], comments?: { count: number }[] }

export async function toMemory(row: unknown, people: Session['people']): Promise<Memory> {
  const r = row as Row, slotOf = (u: string) => people.find(p => p.userId === u)?.slot ?? 0
  const [sm, hi] = await Promise.all([signView(sizeKey(r.couple_id, r.id, 'sm')), signView(sizeKey(r.couple_id, r.id, 'hi'))])
  return { id: r.id, w: r.width, h: r.height, blur: r.blur, sm, hi, date: r.taken_at, place: r.place, alt: r.alt, favorite: r.favorite, video: r.kind === 'video' ? { url: await signVideo(originalKey(r.couple_id, r.id)), seconds: r.seconds } : null, by: slotOf(r.uploaded_by),
    notes: (r.notes ?? []).map(n => ({ by: slotOf(n.author), text: n.body })).sort((a, b) => a.by - b.by),
    marks: (r.marks ?? []).map(n => ({ by: slotOf(n.author), mark: n.mark })).sort((a, b) => a.by - b.by), talk: r.comments?.[0]?.count ?? 0 }
}
export async function getMemory(s: Session, id: string) {
  return toMemory(must(await s.db.from('memories').select(MEMORY_COLS).eq('id', id).maybeSingle()), s.people)
}
