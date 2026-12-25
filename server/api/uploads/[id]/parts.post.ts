import { z } from 'zod'

const Body = z.object({ parts: z.array(z.number().int().min(1).max(1000)).min(1).max(20) })
export default defineEventHandler(async (event) => {
  const { row, key } = await myUpload(event), b = await readValidatedBody(event, v => Body.safeParse(v))
  if (!b.success || b.data.parts.some(n => n > Math.ceil(row.bytes / row.part_size))) throw fail(422, 'bad_form')
  if (!row.upload_id) throw fail(409, 'already_sent')
  return { urls: await Promise.all(b.data.parts.map(n => signPart(key, row.upload_id, n))) }
})
