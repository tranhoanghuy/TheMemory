import type { Me } from '#shared/types/api'

export default defineEventHandler(async (event): Promise<Me> => {
  const db = userDb(event), { data } = await db.auth.getClaims()
  if (!data?.claims?.sub) return { signedIn: false }
  const [members, due, couple] = await Promise.all([db.from('members').select('user_id, slot, name').order('slot'), db.rpc('letters_waiting'), db.from('couples').select('together_since').maybeSingle()])
  const people = must(members)
  if (!people.length && await cutOff(db)) return { signedIn: false }
  for (const { error } of [due, couple]) if (error) console.error('[db]', error.code, error.message) // lời báo hỏng thì thôi báo, không chặn cửa vào kho
  const since: string | null = couple.data?.together_since ?? null
  return { signedIn: true, email: data.claims.email as string, suggestedName: (data.claims.user_metadata as { name?: string })?.name,
    slot: people.find(p => p.user_id === data.claims.sub)?.slot, people: people.map(p => ({ slot: p.slot, name: p.name })), letters: due.data ?? 0, since, day: since && daysTo(since) <= 0 ? 1 - daysTo(since) : null }
})
