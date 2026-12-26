import type { Echo, Memory, ReelInfo, TripMore } from '#shared/types/api'
import { pickSides, visitOf } from '#shared/utils/trip'

async function memories(s: Session, ids: string[]) {
  const rows = await inParts([...new Set(ids)], async part => must(await s.db.from('memories').select(MEMORY_COLS).in('id', part).eq('status', 'ready').is('deleted_at', null)))
  return new Map((await Promise.all(rows.map(r => toMemory(r, s.people)))).map(m => [m.id, m]))
}
export async function tripPick(s: Session, id: string): Promise<TripMore['pick']> {
  if (s.people.length < 2) return null
  const r = await s.db.rpc('trip_pick', { r: id }), p = r.data as { mine: string | null, done: boolean, theirs: string | null } | null
  ran(r)
  if (!p) return null
  const got = await memories(s, [p.mine, p.theirs].filter(v => v !== null))
  return { mine: got.get(p.mine ?? '') ?? null, done: p.done, theirs: got.get(p.theirs ?? '') ?? null }
}
/** Lịch của chuyến, để sửa ngày đi. Về quá 30 ngày thì thôi không nhắc nữa. */
export async function tripPlan(s: Session, id: string) {
  const r = await s.db.from('plans').select(PLAN_COLS).eq('id', id).maybeSingle()
  ran(r)
  const p = r.data && toPlan(r.data)
  return p && p.wait >= -30 ? p : null
}
export async function tripSides(s: Session, id: string): Promise<TripMore['sides']> {
  if (s.people.length < 2) return []
  const pairs = pickSides(must(await s.db.rpc('trip_sides', { r: id })) as { a: string, b: string, at: string, gap: number }[])
  const got = await memories(s, pairs.flatMap(p => [p.a, p.b]))
  return pairs.flatMap((p) => { const a = got.get(p.a), b = got.get(p.b); return a && b ? [{ a, b, gap: p.gap }] : [] })
}
export async function tripEcho(s: Session, id: string): Promise<Echo | null> {
  const same = new Set((must(await s.db.rpc('same_place', { r: id })) as { id: string }[]).map(v => v.id))
  if (same.size < 2) return null
  const reels = (must(await s.db.rpc('reel_list')) as ReelInfo[]).filter(r => same.has(r.id)), v = visitOf(reels, id), mine = reels.find(r => r.id === id)
  if (!v || !mine) return null
  // Bìa đứng đầu, thêm vài tấm rải đều
  const faces = async (r: ReelInfo) => [...new Set([r.cover!, ...(must(await s.db.rpc('reel_picks', { r_id: r.id, size: 4 })) as { id: string }[]).map(p => p.id)])].slice(0, 4)
  const [here, there] = await Promise.all([faces(mine), faces(v.other)]), got = await memories(s, [...here, ...there]), list = (ids: string[]) => ids.map(i => got.get(i)).filter((m): m is Memory => !!m)
  return { nth: v.nth, times: v.times, other: { ...v.other, cover: undefined }, here: list(here), there: list(there) }
}
