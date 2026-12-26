/** Bỏ lịch thôi; ảnh đã vào chuyến thì vẫn ở đó */
export default defineEventHandler(async (event) => {
  const s = await requireMember(event), id = uuid(getRouterParam(event, 'id'))
  must(await s.db.from('plans').delete().eq('id', id).select('id').maybeSingle())
  return { ok: true }
})
