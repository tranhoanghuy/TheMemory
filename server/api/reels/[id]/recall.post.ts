import { z } from 'zod'
import type { RecallChange } from '#shared/types/api'

const Body = z.object({ recall: z.boolean() })
/** Thôi gợi lại (hoặc gợi lại) trọn cuộn, dài bao nhiêu cũng được */
export default defineEventHandler(async (event): Promise<RecallChange> => {
  const s = await requireMember(event), id = uuid(getRouterParam(event, 'id')), b = await readValidatedBody(event, v => Body.safeParse(v))
  if (!b.success) throw fail(422, 'bad_form')
  return must(await s.db.rpc('set_reel_recall', { r: id, wanted: b.data.recall })) as RecallChange
})
