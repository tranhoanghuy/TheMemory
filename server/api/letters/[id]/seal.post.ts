/** Bản ghi đã lên kho đủ thì niêm phong. Gọi lại nhiều lần vẫn an toàn. */
export default defineEventHandler(async (event) => {
  const s = await requireMember(event), id = uuid(getRouterParam(event, 'id')), db = adminDb()
  const row = must(await db.from('letters').select('bytes, sealed_at').eq('id', id).eq('couple_id', s.coupleId).eq('author', s.userId).maybeSingle())
  if (!row.sealed_at) {
    if (await sizeOf(letterKey(s.coupleId, id)) !== Number(row.bytes)) throw fail(409, 'incomplete')
    ran(await db.from('letters').update({ sealed_at: new Date().toISOString() }).eq('id', id))
  }
  return { ok: true }
})
