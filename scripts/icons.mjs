// Vẽ biểu tượng ứng dụng: một khung phim dương bản, khoanh bút sáp. Chạy lại khi đổi hình: node scripts/icons.mjs
import sharp from 'sharp'

const art = (pad) => { // pad: lề an toàn để Android cắt tròn không mất hình
  const s = 512 - pad * 2, x = v => pad + v * s
  const holes = Array.from({ length: 5 }, (_, i) => [0.1, 0.82].map(y => `<rect x="${x(0.1 + i * 0.172)}" y="${x(y)}" width="${s * 0.09}" height="${s * 0.08}" rx="${s * 0.015}"/>`).join('')).join('')
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512"><rect width="512" height="512" fill="#15110F"/><g fill="#EDF1F0">${holes}</g>
    <rect x="${x(0.1)}" y="${x(0.25)}" width="${s * 0.8}" height="${s * 0.5}" fill="#EDF1F0"/><path d="M${x(0.1)} ${x(0.75)}V${x(0.6)}L${x(0.36)} ${x(0.42)}L${x(0.56)} ${x(0.6)}L${x(0.68)} ${x(0.5)}L${x(0.9)} ${x(0.66)}V${x(0.75)}Z" fill="#34423f"/>
    <path d="M${x(0.2)} ${x(0.36)}C${x(0.34)} ${x(0.22)} ${x(0.74)} ${x(0.24)} ${x(0.82)} ${x(0.42)}C${x(0.88)} ${x(0.62)} ${x(0.6)} ${x(0.76)} ${x(0.4)} ${x(0.71)}C${x(0.18)} ${x(0.66)} ${x(0.12)} ${x(0.44)} ${x(0.3)} ${x(0.3)}" fill="none" stroke="#D9352A" stroke-width="${s * 0.035}" stroke-linecap="round"/></svg>`)
}
for (const [name, size, pad] of [['icon-192', 192, 0], ['icon-512', 512, 0], ['icon-mask', 512, 64], ['apple-touch-icon', 180, 24]]) await sharp(art(pad)).resize(size).png({ compressionLevel: 9 }).toFile(`public/${name}.png`)
