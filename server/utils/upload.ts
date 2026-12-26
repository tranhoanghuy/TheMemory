import type { H3Event } from 'h3'

export async function myUpload(event: H3Event) {
  const s = await requireMember(event), id = uuid(getRouterParam(event, 'id'))
  const row = must(await adminDb().from('memories').select('id, status, bytes, upload_id, part_size, file_name').eq('id', id).eq('couple_id', s.coupleId).neq('status', 'failed').maybeSingle()) // 'failed': đã bỏ, chỉ còn chờ dọn tệp
  return { s, row, key: originalKey(s.coupleId, id) }
}
