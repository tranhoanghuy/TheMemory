export default defineEventHandler(async (event) => {
  const { row, key } = await myUpload(event)
  if (row.status === 'ready') throw fail(409, 'already_sent')
  if (row.upload_id) await abortMultipart(key, row.upload_id)
  else await deleteObject(key)
  ran(await adminDb().from('memories').delete().eq('id', row.id))
  return { ok: true }
})
