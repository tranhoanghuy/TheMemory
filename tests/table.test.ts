import { describe, expect, it } from 'vitest'
import { clampCam, hit, layoutReel, neighbour, parseSpring, stepSpring, toScreen, toWorld, windowOf, zoomAt } from '../app/utils/table'

describe('mặt bàn', () => {
  it.each([[1, 6], [18, 6], [60, 6], [20, 2], [18, 4]])('xếp %i tấm vào %i cột không chồng quá nhiều', (n, cols) => {
    const mm = 4, l = layoutReel(n, cols, mm)
    expect(l.spots).toHaveLength(n)
    for (const s of l.spots) {
      expect(Math.abs(s.tilt)).toBeLessThanOrEqual(3)
      expect(s.x - 25 * mm).toBeGreaterThanOrEqual(-1)
      expect(s.x + 25 * mm).toBeLessThanOrEqual(l.w + 1)
      expect(s.y + 25 * mm).toBeLessThanOrEqual(l.h)
    }
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const a = l.spots[i]!, b = l.spots[j]!
      expect(Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y))).toBeGreaterThan(48 * mm)
    }
  })
  it('xếp lại lần nữa vẫn y nguyên', () => expect(layoutReel(18, 6, 4)).toEqual(layoutReel(18, 6, 4)))
  it.each([[3, 2], [2, 3], [1, 1], [3, 1], [1, 4], [16, 9]])('ô cửa %i:%i giữ tỉ lệ và nằm gọn trong khung', (w, h) => {
    const s = windowOf(w, h)
    expect(s.w / s.h).toBeCloseTo(w / h)
    expect(Math.max(s.w, s.h)).toBeLessThanOrEqual(43)
  })
  it('zoom giữ nguyên điểm dưới con trỏ', () => {
    const a = { x: 30, y: -20, z: 1 }, before = toWorld(a, 400, 300), b = zoomAt(a, 400, 300, 2.2)
    const p = toScreen(b, before.x, before.y)
    expect(p.x).toBeCloseTo(400); expect(p.y).toBeCloseTo(300)
  })
  it('không kéo mất bàn', () => {
    const pad = { top: 80, bottom: 80, side: 20 }
    const c = clampCam({ x: 9999, y: -9999, z: 1 }, { w: 2000, h: 2000 }, { w: 1000, h: 800 }, pad)
    expect(c).toEqual({ x: 20, y: 720 - 2000, z: 1 })
    expect(clampCam({ x: 0, y: 0, z: 1 }, { w: 400, h: 100 }, { w: 1000, h: 800 }, pad).x).toBe(300)
  })
  it('chạm trúng tấm trên cùng, kể cả khi nghiêng', () => {
    const s = [{ x: 0, y: 0, tilt: 0 }, { x: 60, y: 0, tilt: 45 }]
    expect(hit(s, 45, 0, 50)).toBe(1)
    expect(hit(s, -40, 0, 50)).toBe(0)
    expect(hit(s, 300, 0, 50)).toBe(-1)
    expect(hit(s, 60 + 65, 0, 50)).toBe(1)
  })
  it('phím mũi tên đi tới tấm kề', () => {
    const s = [{ x: 0, y: 0, tilt: 0 }, { x: 100, y: 5, tilt: 0 }, { x: 5, y: 100, tilt: 0 }]
    expect(neighbour(s, 0, 1, 0)).toBe(1)
    expect(neighbour(s, 0, 0, 1)).toBe(2)
    expect(neighbour(s, 0, -1, 0)).toBe(-1)
  })
  it('spring dừng đúng đích kể cả khi rớt khung', () => {
    const b = { x: 0, v: 0 }, s = parseSpring(' 900 54 .8')
    for (let i = 0; i < 20; i++) stepSpring(b, 100, s, 0.05)
    expect(b.x).toBeCloseTo(100, 1)
  })
})
