import type { Usage } from '#shared/types/api'

export default defineEventHandler(async (event): Promise<Usage> => {
  const s = await requireMember(event), [used, letters] = await Promise.all([s.db.rpc('archive_usage'), letterCount(s)]), rows = must(used) as { year: number | null, kind: 'photo' | 'video', trashed: boolean, total: number, bytes: number }[]
  const sum = (l: typeof rows) => l.reduce((a, r) => a + Number(r.bytes), 0), years = Map.groupBy(rows.filter(r => !r.trashed), r => r.year)
  return {
    letters,
    photo: sum(rows.filter(r => r.kind === 'photo')), video: sum(rows.filter(r => r.kind === 'video')), limit: (Number(process.env.STORAGE_LIMIT_GB) || 200) * 1e9,
    years: [...years].sort(([a], [b]) => (b ?? 0) - (a ?? 0)).map(([year, l]) => ({ year, total: l.reduce((a, r) => a + Number(r.total), 0), bytes: sum(l) })),
  }
})
