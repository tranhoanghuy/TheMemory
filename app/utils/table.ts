/** Toán học của mặt bàn. Không đụng DOM để test được. */
export interface Cam { x: number, y: number, z: number }
export interface Spot { x: number, y: number, tilt: number }
export interface Size { w: number, h: number }
export interface Layout { spots: Spot[], w: number, h: number, title: { x: number, y: number, w: number } }
export interface SpringCfg { stiffness: number, damping: number, mass: number }

export const MOUNT = 50 // mm, cạnh khung slide

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/** Số giả ngẫu nhiên 0..1, cố định theo hạt giống: mỗi tấm luôn nằm đúng chỗ của nó */
export function rand(seed: number) {
  let t = (seed + 1) * 0x6D2B79F5
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

/** Ô cửa của khung slide (mm), giữ đúng tỉ lệ ảnh nên không bao giờ cắt ảnh. big: điện thoại, viền khung mỏng hơn để ảnh to hơn */
export function windowOf(w: number, h: number, big = false): Size {
  const r = w / h
  const long = r > 2 || r < 0.5 ? 43 : 36
  let s = r >= 1 ? { w: long, h: long / r } : { w: long * r, h: long }
  const k = Math.min(1, Math.sqrt(1000 / (s.w * s.h))) // ảnh vuông không to hơn hẳn ảnh 3:2
  s = { w: s.w * k, h: s.h * k }
  const up = big ? Math.min(1.16, 45 / s.w, 40 / s.h) : 1
  return { w: s.w * up, h: s.h * up }
}

/** Xếp như bằng tay nhưng bám lưới ẩn: ô đều, lệch nhẹ, mỗi hàng để trống một ô */
export function layoutReel(n: number, cols: number, mm: number, lines = 1): Layout {
  const cw = 58 * mm, ch = 59 * mm, narrow = cols <= 2
  const top = narrow ? (24 + 6 * lines) * mm : 0
  const spots: Spot[] = []
  let last = -9 // cột trống của hàng trước; không để hai khoảng trống dính nhau
  for (let row = 0; spots.length < n; row++) {
    const taken = !narrow && row === 0 ? 2 : 0 // hai ô đầu dành cho tên cuộn
    let hole = -1
    if (!narrow && n > 8) { // ít tấm thì bày liền nhau, khoảng trống trông như thiếu
      const free = Array.from({ length: cols - taken }, (_, k) => k + taken).filter(c => Math.abs(c - last) > 1 && (row !== 1 || c > 1))
      hole = free[Math.floor(rand(row * 31 + 7) * free.length)] ?? -1
      last = hole
    }
    for (let c = taken; c < cols && spots.length < n; c++) {
      if (c === hole) continue
      const i = spots.length
      const j = narrow ? 1.6 : 4
      const sign = rand(i * 3 + 2) < 0.5 ? -1 : 1
      spots.push({
        x: (c + 0.5) * cw + (rand(i * 3) - 0.5) * 2 * j * mm,
        y: top + (row + 0.5) * ch + (rand(i * 3 + 1) - 0.5) * 2 * j * mm,
        tilt: sign * (0.4 + rand(i * 3 + 2.5) * 2.4),
      })
    }
  }
  const bottom = Math.max(ch, ...spots.map(s => s.y + ch / 2))
  return { spots, w: cols * cw, h: bottom, title: { x: 5 * mm, y: (narrow ? 5 : 9) * mm, w: (narrow ? cols : 2) * cw - 10 * mm } }
}

export function zoomAt(c: Cam, px: number, py: number, z: number): Cam {
  const k = z / c.z
  return { x: px - (px - c.x) * k, y: py - (py - c.y) * k, z }
}

/** Giữ mặt bàn trong tầm mắt: bàn nhỏ hơn khung thì canh giữa, lớn hơn thì không kéo quá mép */
export function clampCam(c: Cam, world: Size, view: Size, pad: { top: number, bottom: number, side: number }): Cam {
  const axis = (v: number, size: number, lo: number, hi: number) =>
    size <= hi - lo ? (lo + hi - size) / 2 : clamp(v, hi - size, lo)
  return {
    z: c.z,
    x: axis(c.x, world.w * c.z, pad.side, view.w - pad.side),
    y: world.h * c.z <= view.h - pad.top - pad.bottom ? pad.top : axis(c.y, world.h * c.z, pad.top, view.h - pad.bottom),
  }
}

export const toWorld = (c: Cam, sx: number, sy: number) => ({ x: (sx - c.x) / c.z, y: (sy - c.y) / c.z })
export const toScreen = (c: Cam, wx: number, wy: number) => ({ x: wx * c.z + c.x, y: wy * c.z + c.y })

/** Tấm nằm dưới một điểm; tấm sau đè tấm trước nên duyệt từ cuối */
export function hit(spots: Spot[], x: number, y: number, half: number): number {
  for (let i = spots.length - 1; i >= 0; i--) {
    const s = spots[i]!, a = -s.tilt * Math.PI / 180
    const dx = x - s.x, dy = y - s.y
    if (Math.abs(dx * Math.cos(a) - dy * Math.sin(a)) <= half && Math.abs(dx * Math.sin(a) + dy * Math.cos(a)) <= half) return i
  }
  return -1
}

/** Tấm gần nhất theo hướng phím mũi tên; ưu tiên tấm thẳng hàng */
export function neighbour(spots: Spot[], from: number, dx: number, dy: number): number {
  const a = spots[from]!
  let best = -1, score = Infinity
  spots.forEach((s, i) => {
    if (i === from) return
    const along = (s.x - a.x) * dx + (s.y - a.y) * dy
    const across = Math.abs((s.x - a.x) * dy) + Math.abs((s.y - a.y) * dx)
    if (along <= across * 0.6) return
    const v = along + across * 2
    if (v < score) { score = v; best = i }
  })
  return best
}

/** Đọc token "stiffness damping mass" */
export function parseSpring(v: string): SpringCfg {
  const [stiffness, damping, mass] = v.trim().split(/\s+/).map(Number)
  if (!stiffness || !damping || !mass) return { stiffness: 420, damping: 30, mass: 1 }
  return { stiffness, damping, mass }
}

export interface Pulse { x: number, v: number }
/** Một khung hình của spring, chia bước nhỏ để ổn định khi rớt khung */
export function stepSpring(b: Pulse, target: number, s: SpringCfg, dt: number) {
  const n = Math.max(1, Math.ceil(dt / 0.004)), h = dt / n
  for (let i = 0; i < n; i++) {
    b.v += (-s.stiffness * (b.x - target) - s.damping * b.v) / s.mass * h
    b.x += b.v * h
  }
}
