import { describe, expect, it, vi } from 'vitest'
import { sniff } from '../shared/utils/limits'
import { filmStrip, readMoov } from '../server/utils/video'
import sharp from 'sharp'

vi.stubGlobal('getRange', () => {})
const mvhd = (secs1904: number, scale: number, span: number, tail = '') => {
  const b = Buffer.alloc(40)
  b.writeUInt32BE(0, 0); b.writeUInt32BE(secs1904, 4); b.writeUInt32BE(secs1904, 8); b.writeUInt32BE(scale, 12); b.writeUInt32BE(span, 16)
  return Buffer.concat([Buffer.from('\0\0\0\x6cmvhd', 'latin1'), b, Buffer.from(tail, 'latin1')])
}
const at = (iso: string) => Date.parse(iso) / 1000 + 2082844800

describe('đọc MP4/MOV', () => {
  it('đổi giờ UTC sang giờ treo tường, đọc thời lượng', () => {
    expect(readMoov(mvhd(at('2024-03-14T18:30:00Z'), 1000, 32400), 'Asia/Ho_Chi_Minh')).toMatchObject({ takenAt: '2024-03-15T01:30:00', seconds: 32.4 })
  })
  it('ưu tiên giờ địa phương và vị trí iPhone ghi', () => {
    const m = readMoov(mvhd(at('2024-03-14T18:30:00Z'), 600, 600, 'com.apple.quicktime.location.ISO6709 com.apple.quicktime.creationdate data +16.4637+107.5909+010.1/ data 2024-03-14T20:30:00+0200'), 'Asia/Ho_Chi_Minh')
    expect(m).toEqual({ takenAt: '2024-03-14T20:30:00', seconds: 1, lat: 16.4637, lng: 107.5909 })
  })
  it('vị trí Android, và bỏ ngày 1904', () => {
    expect(readMoov(mvhd(0, 1000, 0, '\0\x1e\xA9xyz\0\x12\x15\xc7-33.8688+151.2093/'), 'UTC')).toMatchObject({ takenAt: null, lat: -33.8688, lng: 151.2093 })
  })
  it('nhận dạng theo nội dung', () => {
    const f = (b: string) => sniff(Buffer.from(`\0\0\0\x18ftyp${b}`, 'latin1'))
    expect([f('isom'), f('qt  '), f('heic'), f('avif')]).toEqual(['video/mp4', 'video/quicktime', 'image/heic', null])
  })
  it('đoạn phim luôn vừa ô cửa slide, kể cả khi không có khung hình', async () => {
    const frame = (w: number, h: number) => sharp({ create: { width: w, height: h, channels: 3, background: 'red' } }).jpeg().toBuffer()
    for (const frames of [[await frame(800, 450)], [await frame(450, 800)], []]) {
      const m = await sharp(await filmStrip(frames)).metadata(), r = m.width / m.height
      expect(r).toBeGreaterThan(0.5); expect(r).toBeLessThan(2)
    }
  })
})
