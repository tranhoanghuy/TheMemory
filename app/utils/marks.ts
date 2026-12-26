import type { MarkKind, Memory } from '#shared/types/api'

/** Dấu bút sáp thả lên ảnh. Vẽ tay một nét, không dùng emoji. */
export const MARKS: { kind: MarkKind, name: string, d: string }[] = [
  { kind: 'love', name: 'Thích lắm', d: 'M4 15C0 6 10 1 17 3 24 6 23 18 15 21 8 23 3 17 5.5 11 8 6 16 6 18 11 19 16 13 19 9.5 16.5' },
  { kind: 'star', name: 'Đáng nhớ', d: 'M6 20.5L12.3 3 17.5 20 3 9.5 21.5 8.5 6.5 20.5' },
  { kind: 'laugh', name: 'Buồn cười', d: 'M7.5 5.5C7 7 7 8 7.3 9.5M16.5 5C16 6.5 16.2 8 16.5 9M3.5 12.5C5.5 21 18 22 20.5 12' },
  { kind: 'wow', name: 'Ôi trời', d: 'M8 3C7.5 7 7.6 11 8.2 15M8.3 19.5L8.7 20.5M16.5 2.5C15.6 7 15.5 11 15.8 14.5M15.5 19L15.8 20.3' },
]
export const markName = (k: MarkKind) => MARKS.find(m => m.kind === k)!.name
export const withMark = <T extends Memory>(m: T, by: 0 | 1, mark: MarkKind | null): T => ({ ...m, marks: [...(m.marks ?? []).filter(v => v.by !== by), ...(mark ? [{ by, mark }] : [])].sort((a, b) => a.by - b.by) })

/** "vừa xong", "12 phút trước", "14:20 hôm qua", "14:20, 3/12/2026" */
export function agoText(iso: string, now = Date.now()) {
  const t = new Date(iso), min = Math.floor((now - t.getTime()) / 6e4)
  if (min < 1) return 'vừa xong'
  if (min < 60) return `${min} phút trước`
  const clock = `${t.getHours()}:${String(t.getMinutes()).padStart(2, '0')}`, midnight = new Date(now)
  midnight.setHours(0, 0, 0, 0)
  if (t >= midnight) return `${clock} hôm nay`
  midnight.setDate(midnight.getDate() - 1)
  return t >= midnight ? `${clock} hôm qua` : `${clock}, ${t.getDate()}/${t.getMonth() + 1}/${t.getFullYear()}`
}
