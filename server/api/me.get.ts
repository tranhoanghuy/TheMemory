import type { Me } from '#shared/types/api'

export default defineEventHandler(async (event): Promise<Me> => {
  const db = userDb(event), { data } = await db.auth.getClaims()
  if (!data?.claims?.sub) return { signedIn: false }
  const people = must(await db.from('members').select('user_id, slot, name').order('slot'))
  return { signedIn: true, email: data.claims.email as string, suggestedName: (data.claims.user_metadata as { name?: string })?.name,
    slot: people.find(p => p.user_id === data.claims.sub)?.slot, people: people.map(p => ({ slot: p.slot, name: p.name })) }
})
