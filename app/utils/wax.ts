/** Nét bút sáp khoanh tấm yêu thích: vẽ như tay đang khoanh, bỏ chọn thì mờ đi */
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches
export function drawWax(el: Element, done: () => void) {
  const path = el.querySelector('path')!, m = path.getScreenCTM(), all = path.getTotalLength()
  if (still() || !m || !all) return done()
  // Nét không giãn theo khung (non-scaling-stroke) nên phải đo chiều dài thật trên màn hình
  let len = 0, last: DOMPoint | undefined
  for (let i = 0; i <= 48; i++) { const p = path.getPointAtLength(all * i / 48).matrixTransform(m); if (last) len += Math.hypot(p.x - last.x, p.y - last.y); last = p }
  len = Math.ceil(len * 1.03)
  const a = path.animate({ strokeDasharray: [`${len} ${len}`, `${len} ${len}`], strokeDashoffset: [len, 0] }, { duration: 350, easing: 'cubic-bezier(.45,.05,.35,1)' })
  a.onfinish = a.oncancel = () => done()
}
export function fadeWax(el: Element, done: () => void) {
  const a = el.animate({ opacity: [1, 0] }, { duration: 120 })
  a.onfinish = a.oncancel = () => done()
}
