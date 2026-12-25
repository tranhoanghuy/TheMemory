export default defineEventHandler(async (event) => {
  const s = await requireMember(event)
  return { token: must(await s.db.rpc('create_invite')) as string }
})
