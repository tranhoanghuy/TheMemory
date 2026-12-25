import { z } from 'zod'
import type { UploadResult } from '#shared/types/api'

/** Khung hình do trình duyệt chụp (chỉ video), và múi giờ vì MP4 và Google ghi giờ UTC */
const Body = z.object({ frames: z.array(z.string().max(600_000).regex(/^[A-Za-z0-9+/=]+$/)).max(3).optional(), tz: z.string().max(60).refine(v => { try { return !!new Intl.DateTimeFormat('vi', { timeZone: v }) } catch { return false } }).optional(),
  /** Ngày, nơi chụp Google Photos ghi riêng; chỉ dùng khi chính tệp không có */
  hint: z.object({ at: z.number().int().nullable(), lat: z.number().min(-90).max(90).nullable(), lng: z.number().min(-180).max(180).nullable() }).optional() })

/** Ghép tệp, đọc ngày và nơi chốn, tạo bản hiển thị, xếp vào cuộn. Gọi lại nhiều lần vẫn an toàn. */
export default defineEventHandler(async (event): Promise<UploadResult> => {
  const { s, row, key } = await myUpload(event), db = adminDb(), b = await readValidatedBody(event, v => Body.safeParse(v ?? {}))
  if (!b.success) throw fail(422, 'bad_form')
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
    const video = isVideo(sniff(await getRange(key, 0, 15)))
    if (!video && Number(row.bytes) > MAX_IMAGE) { await drop(); throw fail(413, 'too_big') }
    let pic: Awaited<ReturnType<typeof develop>>, meta: Awaited<ReturnType<typeof readMeta>> & { seconds?: number | null }
    try {
      if (video) {
        const moov = await findMoov(key, Number(row.bytes))
        if (!moov) throw new BadImage('decode')
        meta = readMoov(moov, b.data.tz ?? 'Asia/Ho_Chi_Minh')
        pic = { ...await develop(await filmStrip((b.data.frames ?? []).map(f => Buffer.from(f, 'base64')))), mime: 'video/mp4', sha256: await hashObject(key) }
      }
      else {
        const buf = await getObject(key)
        pic = await develop(buf); meta = await readMeta(buf)
      }
    }
    catch (e) {
      if (!(e instanceof BadImage)) throw e
      await drop()
      throw fail(422, e.message === 'type' ? 'bad_type' : video ? 'bad_video' : 'bad_image')
    }
    const { hint, tz = 'Asia/Ho_Chi_Minh' } = b.data
    if (!meta.takenAt && hint?.at && hint.at * 1000 > Date.UTC(1950, 0) && hint.at * 1000 < Date.now() + 48 * 3600e3) meta.takenAt = wall(hint.at * 1000, tz)
    if (meta.lat === null && hint?.lat && hint.lng) { meta.lat = hint.lat; meta.lng = hint.lng }
    const place = meta.lat === null ? null : nearestPlace(meta.lat, meta.lng!)
    const hi = sizeKey(s.coupleId, row.id, 'hi'), sm = sizeKey(s.coupleId, row.id, 'sm')
    await Promise.all([putObject(hi, pic.hi, 'image/webp'), putObject(sm, pic.sm, 'image/webp')])
    const saved = await patch({ status: 'ready', kind: video ? 'video' : 'photo', seconds: meta.seconds ?? null, mime: pic.mime, width: pic.width, height: pic.height, blur: pic.blur, sha256: pic.sha256,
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
