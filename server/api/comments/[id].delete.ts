/** Mỗi người chỉ xóa được lời của mình; hàng rào nằm ở database */
export default defineEventHandler(async (event) => {
  const s = await requireMember(event), id = uuid(getRouterParam(event, 'id'))
  must(await s.db.from('comments').delete().eq('id', id).eq('author', s.userId).select('id').maybeSingle())
  return { ok: true }
})
