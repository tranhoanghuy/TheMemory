/** Tải ảnh gốc: chuyển hướng tới link ký 5 phút, mang tên tệp ban đầu */
export default defineEventHandler(async (event) => {
  const s = await requireMember(event), id = uuid(getRouterParam(event, 'id'))
  const m = must(await s.db.from('memories').select('file_name').eq('id', id).eq('status', 'ready').maybeSingle())
  return sendRedirect(event, await signDownload(originalKey(s.coupleId, id), m.file_name))
})
