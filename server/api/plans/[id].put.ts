import type { Plan } from '#shared/types/api'

export default defineEventHandler(async (event): Promise<Plan> => {
  const s = await requireMember(event), id = uuid(getRouterParam(event, 'id')), b = await readValidatedBody(event, v => PlanBody.safeParse(v))
  if (!b.success) throw fail(422, 'bad_plan')
  return toPlan(must(await s.db.from('plans').update(b.data).eq('id', id).select(PLAN_COLS).maybeSingle()))
})
