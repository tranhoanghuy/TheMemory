export default defineEventHandler(async (event) => {
  const { s, row } = await myUpload(event)
  if (row.status === 'ready') throw fail(409, 'already_sent')
  await discard(s.coupleId, row.id, row.upload_id)
  return { ok: true }
})
