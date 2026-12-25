import type { Me } from '#shared/types/api'

export default defineEventHandler(async (event): Promise<Me> => {
  const db = userDb(event), { data } = await db.auth.getClaims()
  if (!data?.claims?.sub) return { signedIn: false }
  const [members, due] = await Promise.all([db.from('members').select('user_id, slot, name').order('slot'), db.rpc('letters_waiting')])
  const people = must(members)
  if (due.error) console.error('[db]', due.error.code, due.error.message) // lời báo hỏng thì thôi báo, không chặn cửa vào kho
  return { signedIn: true, email: data.claims.email as string, suggestedName: (data.claims.user_metadata as { name?: string })?.name,
    slot: people.find(p => p.user_id === data.claims.sub)?.slot, people: people.map(p => ({ slot: p.slot, name: p.name })), letters: due.data ?? 0 }
})
