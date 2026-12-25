import { z } from 'zod'

const Body = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('text'), text: LetterText, opensOn: OpensOn }),
  z.object({ kind: z.enum(['audio', 'video']), mime: z.enum(['audio/mp4', 'audio/webm', 'video/mp4', 'video/webm']), bytes: z.number().int().positive().max(MAX_LETTER), opensOn: OpensOn })
    .refine(b => b.mime.startsWith(b.kind)),
])
/** Thư viết: niêm phong ngay. Ghi âm, video: trả link để trình duyệt tải thẳng lên kho, rồi gọi seal. */
export default defineEventHandler(async (event): Promise<{ id: string, url?: string }> => {
  const s = await requireMember(event), b = await readValidatedBody(event, v => Body.safeParse(v))
  if (!b.success) throw fail(422, 'bad_letter')
  const d = b.data, text = d.kind === 'text'
  const { id } = must(await adminDb().from('letters').insert({ couple_id: s.coupleId, author: s.userId, kind: d.kind, opens_on: d.opensOn,
    ...(text ? { body: d.text, sealed_at: new Date().toISOString() } : { mime: d.mime, bytes: d.bytes }) }).select('id').single())
  if (!text) return { id, url: await signPut(letterKey(s.coupleId, id)) }
  ran(await s.db.from('letter_drafts').delete().eq('author', s.userId))
  return { id }
})
