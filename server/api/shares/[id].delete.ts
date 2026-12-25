export default defineEventHandler(async (event) => {
  const s = await requireMember(event)
  must(await s.db.from('shares').delete().eq('id', uuid(getRouterParam(event, 'id'))).select('id').maybeSingle())
  return { ok: true }
})
