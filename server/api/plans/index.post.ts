import type { Plan } from '#shared/types/api'

export default defineEventHandler(async (event): Promise<Plan> => {
  const s = await requireMember(event), b = await readValidatedBody(event, v => NewPlan.safeParse(v))
  if (!b.success) throw fail(422, 'bad_plan')
  return toPlan(must(await s.db.from('plans').insert(b.data).select(PLAN_COLS).single()))
})
