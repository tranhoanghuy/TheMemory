import type { RecallChange } from '#shared/types/api'

/** Máy chủ nhận tối đa 500 tấm mỗi lần */
export async function recallMany(ids: string[], recall: boolean): Promise<RecallChange> {
  const all: RecallChange = { ids: [], count: 0, waiting: 0 }
  for (let i = 0; i < ids.length; i += 500) {
    const r = await $fetch<RecallChange>('/api/memories/bulk', { method: 'POST', body: { do: 'recall', recall, ids: ids.slice(i, i + 500) } })
    all.ids.push(...r.ids); all.count += r.count; all.waiting += r.waiting
  }
  return all
}
export const recallReel = (id: string, recall: boolean) => $fetch<RecallChange>(`/api/reels/${id}/recall`, { method: 'POST', body: { recall } })
export const hiddenText = (r: RecallChange) => [r.count ? `Sẽ không gợi lại ${r.count} tấm cho cả hai người` : 'Các tấm này vốn đã không gợi lại', r.waiting && `Bỏ qua ${r.waiting} tấm chờ tráng`].filter(Boolean).join('. ')
