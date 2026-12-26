import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { gather, readHint, sidecars } from '../app/utils/takeout'
import { readZip, unzip } from '../app/utils/zip'
import { zip, zipSize, type Packed } from '../server/utils/zip'
import { makeZip, zipOk, zipRead } from './zip-cli.mjs'

const file = (path: string, text: string): Packed => ({ path, size: Buffer.byteLength(text), date: '2024-03-14T17:20:06', open: async () => (async function* () { yield Buffer.from(text) })() })
const pack = async (files: Packed[]) => { const out: Uint8Array[] = []; for await (const c of zip(files)) out.push(c); return Buffer.concat(out) }
const loose = (name: string, body: BlobPart, path = name) => ({ file: new File([body], name), path })

describe('ZIP', () => {
  it('ghi rồi đọc lại y nguyên, đúng dung lượng báo trước', async () => {
    const files = [file('2024/03/Huế 1.jpg', 'một'), file('2024/ghi-chú.json', '{}'), file('rỗng.jpg', '')], buf = await pack(files), blob = new Blob([buf])
    expect(buf.length).toBe(zipSize(files))
    const list = await readZip(blob)
    expect(list.map(e => e.path)).toEqual(files.map(f => f.path))
    expect(await (await unzip(blob, list[0]!)).text()).toBe('một')
  })
  it('chương trình ZIP của máy đọc được, đủ cả mã kiểm', async () => {
    const at = join(mkdtempSync(join(tmpdir(), 'zip-')), 'a.zip')
    const buf = await pack([file('a/b.txt', 'xin chào'), file('c.txt', 'x'.repeat(5000))]); writeFileSync(at, buf)
    expect(zipOk(at)).toBe(true); expect(zipRead(at, 'a/b.txt').toString()).toBe('xin chào')
    buf[buf.indexOf('xin chào')]! ^= 1; writeFileSync(at, buf); expect(zipOk(at)).toBe(false) // sai một bit là phải biết
  })
  it('đọc ZIP có nén do chương trình khác tạo', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'zip-')); writeFileSync(join(dir, 'a.txt'), 'nén '.repeat(3000))
    makeZip(join(dir, 'o.zip'), dir, ['a.txt'])
    const blob = new Blob([readFileSync(join(dir, 'o.zip'))]), [e] = await readZip(blob)
    expect(e!.method).toBe(8); expect(await (await unzip(blob, e!)).text()).toBe('nén '.repeat(3000))
  })
  it('trên 65.535 mục thì dùng ZIP64', async () => {
    const files = Array.from({ length: 65_540 }, (_, i) => file(`${i}.txt`, 'a')), buf = await pack(files)
    expect(buf.length).toBe(zipSize(files)); expect((await readZip(new Blob([buf]))).length).toBe(65_540)
  })
  it('tệp không phải ZIP thì báo', async () => { await expect(readZip(new Blob(['không phải zip']))).rejects.toThrow() })
  it('tệp gốc thiếu byte thì dừng, không giao bản thiếu', async () => { await expect(pack([{ ...file('a', 'abc'), size: 9 }])).rejects.toThrow() })
})

describe('Google Takeout', () => {
  it.each([
    ['IMG_1.jpg', 'IMG_1.jpg.json'], ['IMG_1.jpg', 'IMG_1.jpg.supplemental-metadata.json'], ['IMG_1.jpg', 'IMG_1.jpg.supplemental-me.json'],
    ['IMG_1(2).jpg', 'IMG_1.jpg(2).json'], ['IMG_1(2).jpg', 'IMG_1.jpg.supplemental-metadata(2).json'], ['IMG_1-edited.jpg', 'IMG_1.jpg.supplemental-metadata.json'],
    ['mot-cai-ten-tep-rat-dai-do-ung-dung-khac-dat-cho.jpg', 'mot-cai-ten-tep-rat-dai-do-ung-dung-khac-dat-c.json'],
  ])('%s đi với %s', (a, b) => { expect(sidecars(a)).toContain(b) })
  it('không ghép nhầm sang ảnh khác', () => { expect(sidecars('IMG_1.jpg')).not.toContain('IMG_1.jpg(2).json'); expect(sidecars('IMG_1.jpg')).not.toContain('IMG_12.jpg.json') })
  it('đọc ngày, bỏ vị trí 0,0', () => {
    expect(readHint('{"photoTakenTime":{"timestamp":"1710412805"},"geoData":{"latitude":0,"longitude":0},"geoDataExif":{"latitude":16.46,"longitude":107.59}}')).toEqual({ at: 1710412805, lat: 16.46, lng: 107.59 })
    expect(readHint('hỏng')).toBeUndefined()
  })
  it('JSON nằm ở ZIP khác vẫn ghép được; tệp lạ thì đếm', async () => {
    const a = await pack([file('Takeout/Google Photos/2019/x.jpg', 'ảnh'), file('Takeout/a.html', '')]), b = await pack([file('Takeout/Google Photos/2019/x.jpg.json', '{"photoTakenTime":{"timestamp":"1560000000"}}')])
    const r = await gather([loose('1.zip', new Uint8Array(a)), loose('2.zip', new Uint8Array(b)), loose('hong.zip', 'x')])
    expect(r.items.length).toBe(1); expect(await r.items[0]!.hint!()).toMatchObject({ at: 1560000000 }); expect(r.skipped).toBe(1); expect(r.broken.length).toBe(1)
  })
})
