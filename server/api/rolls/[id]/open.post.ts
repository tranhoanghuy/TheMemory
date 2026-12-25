/** Mở cuộn cho cả hai, kể cả mở sớm. Trả về cuộn trên bàn chứa nhiều tấm nhất. */
export default defineEventHandler(async (event) => {
  const s = await requireMember(event)
  return { reelId: must(await s.db.rpc('open_roll', { r: uuid(getRouterParam(event, 'id')) })) as string }
})
