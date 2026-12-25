/** Cắt khung giữa của đoạn phim ba khung, làm hình chờ cho video. Số đo theo filmStrip ở server/utils/video.ts. */
export function stillOf(src: string) {
  return new Promise<{ url: string, w: number, h: number } | null>((yes) => {
    const im = new Image()
    im.crossOrigin = 'anonymous'
    im.onerror = () => yes(null)
    im.onload = () => {
      const W = im.naturalWidth, H = im.naturalHeight, across = H > W, k = (across ? W : H) / (768 + 148), gap = 14 * k
      const long = ((across ? H : W) - 4 * gap) / 3, w = Math.round(across ? 768 * k : long), h = Math.round(across ? long : 768 * k)
      const c = document.createElement('canvas'); c.width = w; c.height = h
      try { c.getContext('2d')!.drawImage(im, across ? 74 * k : 2 * gap + long, across ? 2 * gap + long : 74 * k, w, h, 0, 0, w, h); yes({ url: c.toDataURL('image/jpeg', 0.8), w, h }) }
      catch { yes(null) }
    }
    im.src = src
  })
}
