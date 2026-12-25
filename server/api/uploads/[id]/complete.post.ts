import type { UploadResult } from '#shared/types/api'

/** Ghép tệp, đọc ngày và nơi chốn, tạo bản hiển thị, xếp vào cuộn. Gọi lại nhiều lần vẫn an toàn. */
export default defineEventHandler(async (event): Promise<UploadResult> => {
  const { s, row, key } = await myUpload(event), db = adminDb()
  const patch = async (v: Record<string, unknown>) => db.from('memories').update(v).eq('id', row.id).select('id').single()
  const drop = async () => { await deleteObject(key); await db.from('memories').delete().eq('id', row.id) }

  if (row.status !== 'ready') {
    if (row.upload_id) {
      const parts = await listParts(key, row.upload_id)
      // Đếm theo kho tệp, không theo lời trình duyệt
      if (parts.reduce((a, p) => a + p.size, 0) !== Number(row.bytes)) throw fail(409, 'incomplete')
      await finishMultipart(key, row.upload_id, parts)
      must(await patch({ upload_id: null, status: 'processing' }))
    }
    const buf = await getObject(key)
    let pic: Awaited<ReturnType<typeof develop>>
    try { pic = await develop(buf) }
    catch (e) {
      if (!(e instanceof BadImage)) throw e
      await drop()
      throw fail(422, e.message === 'type' ? 'bad_type' : 'bad_image')
    }
    const meta = await readMeta(buf), place = meta.lat === null ? null : nearestPlace(meta.lat, meta.lng!)
    const hi = sizeKey(s.coupleId, row.id, 'hi'), sm = sizeKey(s.coupleId, row.id, 'sm')
    await Promise.all([putObject(hi, pic.hi, 'image/webp'), putObject(sm, pic.sm, 'image/webp')])
    const saved = await patch({ status: 'ready', mime: pic.mime, width: pic.width, height: pic.height, blur: pic.blur, sha256: pic.sha256,
      taken_at: meta.takenAt, taken_from: meta.takenAt ? 'exif' : null, lat: meta.lat, lng: meta.lng, place, place_from: place ? 'gps' : null })
    if (saved.error?.code === '23505') {
      const twin = await db.from('memories').select('id').eq('couple_id', s.coupleId).eq('sha256', pic.sha256).eq('status', 'ready').is('deleted_at', null).maybeSingle()
      await Promise.all([drop(), deleteObject(hi), deleteObject(sm)])
      return { duplicateOf: twin.data?.id ?? row.id }
    }
    must(saved)
  }
  const reelId = must(await db.rpc('file_into_reel', { m_id: row.id })) as string
  return { memory: await getMemory(s, row.id), reelId }
})
