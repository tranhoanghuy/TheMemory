/** Xóa hẳn tệp và dữ liệu của những tấm đã nằm trong thùng rác. Tấm chưa xóa thì không đụng tới. */
export async function purge(couple: string, ids: string[]) {
  const db = adminDb()
  const rows = must(await db.from('memories').select('id').eq('couple_id', couple).in('id', ids).not('deleted_at', 'is', null))
  for (const { id } of rows) {
    await Promise.all([originalKey(couple, id), sizeKey(couple, id, 'sm'), sizeKey(couple, id, 'hi')].map(deleteObject))
    ran(await db.from('memories').delete().eq('id', id))
  }
  return rows.length
}
/** Dọn thùng rác quá 30 ngày và lượt tải bỏ dở quá 7 ngày */
export async function sweep() {
  const db = adminDb(), ago = (d: number) => new Date(Date.now() - d * 864e5).toISOString()
  const old = must(await db.from('memories').select('id, couple_id').lt('deleted_at', ago(30)).limit(500))
  for (const c of new Set(old.map(r => r.couple_id))) await purge(c, old.filter(r => r.couple_id === c).map(r => r.id))
  const stuck = must(await db.from('memories').select('id, couple_id, upload_id').in('status', ['uploading', 'processing']).lt('created_at', ago(7)).limit(500))
  for (const r of stuck) {
    const key = originalKey(r.couple_id, r.id)
    if (r.upload_id) await abortMultipart(key, r.upload_id)
    await deleteObject(key)
    ran(await db.from('memories').delete().eq('id', r.id))
  }
  const unsent = must(await db.from('letters').select('id, couple_id').is('sealed_at', null).lt('created_at', ago(7)).limit(500))
  for (const r of unsent) { await deleteObject(letterKey(r.couple_id, r.id)); ran(await db.from('letters').delete().eq('id', r.id)) }
}
