import { z } from 'zod'
import type { DuplicateTicket, UploadTicket } from '#shared/types/api'

const Body = z.object({ name: z.string().min(1).max(255), size: z.number().int().positive(), key: z.string().min(8).max(400), sha256: z.string().regex(/^[0-9a-f]{64}$/).optional() })
/** Mở hoặc nối lại một lượt tải. Cùng dấu vân tay thì trả về các phần đã có. */
export default defineEventHandler(async (event): Promise<UploadTicket | DuplicateTicket> => {
  const s = await requireMember(event), b = await readValidatedBody(event, v => Body.safeParse(v))
  if (!b.success) throw fail(422, 'bad_form')
  const { name, size, key, sha256 } = b.data, db = adminDb()
  if (size > MAX_VIDEO) throw fail(413, 'too_big')
  if (sha256) {
    const dup = await db.from('memories').select('id').eq('couple_id', s.coupleId).eq('sha256', sha256).eq('status', 'ready').is('deleted_at', null).maybeSingle()
    if (dup.data) return { duplicateOf: dup.data.id }
  }
  const old = must(await db.from('memories').select('id, upload_id, part_size').eq('couple_id', s.coupleId).eq('client_key', key).eq('bytes', size).in('status', ['uploading', 'processing']).limit(1))[0]
  if (old) {
    if (!old.upload_id) return { id: old.id, partSize: old.part_size, done: Array.from({ length: Math.ceil(size / old.part_size) }, (_, i) => i + 1) }
    const parts = await listParts(originalKey(s.coupleId, old.id), old.upload_id).catch((e) => { if (e.status === 404) return null; throw fail(502, 'storage') })
    if (parts) return { id: old.id, partSize: old.part_size, done: parts.map(p => p.n) }
    await discard(s.coupleId, old.id, null) // kho đã dọn lượt tải cũ, hoặc đã ghép xong mà chưa kịp ghi lại: làm lại từ đầu
  }
  const row = must(await db.from('memories').insert({ couple_id: s.coupleId, uploaded_by: s.userId, file_name: name, bytes: size, client_key: key, part_size: PART_SIZE }).select('id').single())
  let upload: string | null = null
  try {
    upload = await startMultipart(originalKey(s.coupleId, row.id), 'application/octet-stream')
    ran(await db.from('memories').update({ upload_id: upload }).eq('id', row.id))
  }
  catch {
    await discard(s.coupleId, row.id, upload)
    throw fail(502, 'storage')
  }
  return { id: row.id, partSize: PART_SIZE, done: [] }
})
