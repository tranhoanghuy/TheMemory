/** Bốn tiếng khô, tự tổng hợp nên không cần tệp hay giấy phép. Vật cứng chạm nhau: vài âm riêng tắt nhanh, cộng một chút nhiễu lúc chạm. */
export type SoundName = 'glass' | 'switch' | 'cap' | 'peel'
const RATE = 44100
type Hit = { at: number, noise: number, modes: [hz: number, ms: number, level: number][] }
const hits: Record<Exclude<SoundName, 'peel'>, { ms: number, hits: Hit[] }> = {
  glass: { ms: 90, hits: [{ at: 0, noise: 2, modes: [[1850, 14, 0.5], [3300, 9, 0.35], [5400, 5, 0.2]] }] },
  switch: { ms: 130, hits: [{ at: 0, noise: 2, modes: [[1100, 6, 0.4], [2600, 4, 0.3]] }, { at: 42, noise: 4, modes: [[720, 11, 0.7], [1900, 6, 0.4]] }] },
  cap: { ms: 200, hits: [{ at: 0, noise: 6, modes: [[210, 38, 0.8], [430, 24, 0.5], [1150, 9, 0.25]] }] },
}
export function synth(name: SoundName) {
  let seed = 7
  const noise = () => { seed = (seed * 16807) % 2147483647; return seed / 1073741823.5 - 1 }
  const ms = name === 'peel' ? 260 : hits[name].ms, out = new Float32Array(Math.round(ms * RATE / 1000))
  if (name === 'peel') { // băng dính bóc khỏi hộp: nhiễu lách tách, nhanh dần rồi dứt
    let grain = 0, low = 0
    for (let i = 0; i < out.length; i++) {
      const t = i / out.length
      if (Math.abs(noise()) < 0.004 + t * 0.012) grain = 0.5 + Math.abs(noise()) * 0.5
      grain *= 0.992
      const n = noise(); low += (n - low) * 0.35
      out[i] = (n - low) * (0.12 + grain) * Math.sin(Math.PI * Math.min(1, t * 1.02)) ** 0.6
    }
  }
  else for (const h of hits[name].hits) {
    for (let i = Math.round(h.at * RATE / 1000); i < out.length; i++) {
      const t = i / RATE * 1000 - h.at, soft = Math.min(1, t / 0.4) // vào êm 0,4ms để không nổ loa
      let v = noise() * Math.exp(-t / h.noise) * 0.35
      for (const [hz, decay, level] of h.modes) v += Math.sin(2 * Math.PI * hz * t / 1000) * Math.exp(-t / decay) * level
      out[i]! += v * soft
    }
  }
  const peak = out.reduce((a, v) => Math.max(a, Math.abs(v)), 0), tail = RATE * 0.008
  for (let i = 0; i < out.length; i++) out[i] = out[i]! / peak * 0.9 * Math.min(1, (out.length - 1 - i) / tail)
  return out
}

let ctx: AudioContext | undefined, muted = false
const made = new Map<SoundName, AudioBuffer>()
export const soundOn = () => { try { return localStorage.getItem('sound') === '1' } catch { return false } }
/** Đang thu thì im, kẻo tiếng của máy lọt vào thư */
export const hush = (on: boolean) => { muted = on }
const playing = () => [...document.querySelectorAll<HTMLMediaElement>('video, audio')].some(m => !m.paused && !m.ended)
/** Trả về hàm hủy, dùng khi cảnh bị cắt ngang trước lúc chạm */
export function sound(name: SoundName, after = 0, rate = 1) {
  if (!soundOn() || muted || playing() || typeof AudioContext === 'undefined') return () => {}
  ctx ??= new AudioContext()
  void ctx.resume()
  let b = made.get(name)
  if (!b) { const d = synth(name); b = ctx.createBuffer(1, d.length, RATE); b.copyToChannel(d, 0); made.set(name, b) }
  const s = ctx.createBufferSource(), g = ctx.createGain()
  s.buffer = b; s.playbackRate.value = rate; g.gain.value = 0.28
  s.connect(g).connect(ctx.destination); s.start(ctx.currentTime + after / 1000)
  return () => s.stop()
}
/** Rung nhẹ lúc chạm; giảm chuyển động thì thôi, máy không có thì bỏ qua */
export function buzz(ms: number) { if (!matchMedia('(prefers-reduced-motion: reduce)').matches) navigator.vibrate?.(ms) }
