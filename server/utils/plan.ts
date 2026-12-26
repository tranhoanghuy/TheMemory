import { z } from 'zod'
import type { Plan } from '#shared/types/api'

/** Đi quá một năm thì chắc là gõ nhầm. Sửa thì được chỉnh cả chuyến vừa về. */
export const PlanBody = z.object({ title: z.string().trim().min(1).max(40), starts: z.iso.date(), ends: z.iso.date() })
  .refine(p => p.ends >= p.starts && daysTo(p.starts) >= -366 && daysTo(p.starts) <= 3660 && daysTo(p.ends) - daysTo(p.starts) <= 366)
/** Lên lịch mới thì phải là chuyến chưa về */
export const NewPlan = PlanBody.refine(p => daysTo(p.ends) >= 0)
export const PLAN_COLS = 'id, title, starts, ends'
export const toPlan = (p: Omit<Plan, 'wait'>): Plan => ({ ...p, wait: daysTo(p.starts) > 0 ? daysTo(p.starts) : Math.min(0, daysTo(p.ends)) })
