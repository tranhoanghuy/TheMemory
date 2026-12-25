const filesOf = (couple: string, id: string) => [originalKey(couple, id), sizeKey(couple, id, 'sm'), sizeKey(couple, id, 'hi')]

/** Xóa hết tệp rồi mới xóa dòng dữ liệu. Còn một tệp chưa xóa được thì giữ dòng lại, để lần sau biết đường làm tiếp. */
async function erase(table: 'memories' | 'letters', id: string, jobs: Promise<void>[]) {
  const bad = (await Promise.allSettled(jobs)).find(r => r.status === 'rejected')
  if (bad) throw bad.reason
  ran(await adminDb().from(table).delete().eq('id', id))
}
/** Từng cái một; cái nào lỗi thì ghi lại rồi sang cái kế */
async function each<T extends { id: string }>(rows: T[], work: (r: T) => Promise<void>) {
  let failed = 0
  for (const r of rows) {
    try { await work(r) }
    catch (e) { failed++; console.error('[purge]', r.id, (e as Error).message) }
  }
  return failed
}

/** Xóa hẳn tệp và dữ liệu của những tấm đã nằm trong thùng rác. Tấm chưa xóa thì không đụng tới. */
export async function purge(couple: string, ids: string[]) {
  // Đánh dấu tất cả trước khi xóa tệp đầu tiên: từ đây không khôi phục được, và lượt dọn sẽ làm nốt nếu đứt giữa chừng
  const at = new Date().toISOString(), rows = await inParts(ids, async part => must(await adminDb().from('memories').update({ purging_at: at }).eq('couple_id', couple).in('id', part).not('deleted_at', 'is', null).select('id')))
  const failed = await each(rows, r => erase('memories', r.id, filesOf(couple, r.id).map(eraseObject)))
  return { count: rows.length - failed, failed }
}
/** Dọn thùng rác quá 30 ngày, tấm đang xóa dở, và lượt tải bỏ dở quá 7 ngày */
export async function sweep() {
  const db = adminDb(), ago = (d: number) => new Date(Date.now() - d * 864e5).toISOString()
  // Tấm chưa thử lần nào đi trước, rồi tới tấm thử lâu nhất: vài tấm hỏng mãi không chiếm chỗ của tấm khác
  const old = must(await db.from('memories').select('id, couple_id').or(`purging_at.not.is.null,deleted_at.lt.${ago(30)}`).order('purging_at', { nullsFirst: true }).limit(500))
  let failed = 0
  for (const c of new Set(old.map(r => r.couple_id))) {
    try { failed += (await purge(c, old.filter(r => r.couple_id === c).map(r => r.id))).failed }
    catch (e) { failed++; console.error('[purge]', (e as Error).message) }
  }
  const stuck = must(await db.from('memories').select('id, couple_id, upload_id').in('status', ['uploading', 'processing']).lt('created_at', ago(7)).limit(500))
  failed += await each(stuck, r => erase('memories', r.id, [...r.upload_id ? [eraseMultipart(originalKey(r.couple_id, r.id), r.upload_id)] : [], ...filesOf(r.couple_id, r.id).map(eraseObject)]))
  const unsent = must(await db.from('letters').select('id, couple_id').is('sealed_at', null).lt('created_at', ago(7)).limit(500))
  failed += await each(unsent, r => erase('letters', r.id, [eraseObject(letterKey(r.couple_id, r.id))]))
  if (failed) console.error(`[sweep] còn ${failed} mục chưa xóa được, lượt sau thử lại`)
}
