/** Kích thước chữ tên cuộn trên bàn; CSS của .title dùng cùng số này */
export const TITLE_PX = { size: 34, line1: 38, line2: 70, line3: 90 }

/** Có nên dùng bản WebGL không. Máy yếu hoặc GPU giả lập thì dùng bản CSS. */
export function canUseGL(): boolean {
  const nav = navigator as Navigator & { deviceMemory?: number }
  if ((nav.deviceMemory ?? 8) <= 2 || (nav.hardwareConcurrency ?? 8) <= 2) return false
  try {
    const gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true })
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
    return !!gl
  }
  catch { return false }
}
