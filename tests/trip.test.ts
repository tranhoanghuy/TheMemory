import { describe, expect, it } from 'vitest'
import { pickSides, visitOf } from '../shared/utils/trip'

const at = (clock: string, gap: number, day = '12') => ({ at: `2025-03-${day}T${clock}`, gap })
describe('hai phía', () => {
  it('lấy cặp gần giờ nhau nhất trong mỗi nửa tiếng, xếp theo thời gian', () => {
    const got = pickSides([at('09:00:00', 300), at('09:10:00', 20), at('11:00:00', 90), at('08:00:00', 400)])
    expect(got.map(v => v.at.slice(11, 16))).toEqual(['08:00', '09:10', '11:00'])
  })
  it('không quá số cặp cho phép', () => expect(pickSides(Array.from({ length: 20 }, (_, i) => at('09:00:00', i, String(i + 10))), 8)).toHaveLength(8))
})
describe('trở lại nơi cũ', () => {
  const r = (id: string, first: string, last = first, total = 5) => ({ id, total, first: `${first}T09:00:00`, last: `${last}T18:00:00` })
  const all = [r('c', '2025-06-01', '2025-06-04'), r('a', '2023-03-12', '2023-03-15'), r('a2', '2023-03-20', '2023-03-20', 9), r('b', '2024-01-01')]
  it('lần sau đặt cạnh lần đầu, lần đầu đặt cạnh lần gần nhất', () => {
    expect(visitOf(all, 'c')).toMatchObject({ nth: 3, times: 3, other: { id: 'a2' } })
    expect(visitOf(all, 'a')).toMatchObject({ nth: 1, times: 3, other: { id: 'c' } })
  })
  it('hai cuộn sát ngày nhau là một lần', () => expect(visitOf(all.slice(1, 3), 'a')).toBeNull())
  it('chuyến không có trong danh sách thì thôi', () => expect(visitOf(all, 'x')).toBeNull())
})
