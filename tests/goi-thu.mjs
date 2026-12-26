// Gói tải riêng cho thư, hai người. Cần bản build đang chạy ở 4311. Chạy: node --env-file=.env.local tests/goi-thu.mjs [thư mục ảnh chụp]
import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { crc32 } from 'node:zlib'
import { createClient } from '@supabase/supabase-js'
import { chromium } from 'playwright-core'

const U = process.env.URL ?? 'http://localhost:4311', OUT = process.argv[2], env = process.env
const browser = await chromium.launch({ channel: process.platform === 'win32' ? 'msedge' : 'chrome', args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] })
let bad = 0
const ok = (n, p, x = '') => { if (!p) bad++; console.log(`${p ? 'ĐẠT ' : 'HỎNG'} ${n} ${p ? '' : JSON.stringify(x)}`) }
const day = n => new Date(Date.now() + 7 * 3600e3 + n * 864e5).toISOString().slice(0, 10), mail = () => `t${randomBytes(6).toString('hex')}@example.com`
const person = async (name, invite) => {
  const p = await (await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, colorScheme: 'light', acceptDownloads: true })).newPage()
  p.on('pageerror', e => ok('lỗi JS', false, e.message))
  await call(p, 'POST', '/api/auth/signup', { email: mail(), password: 'mot-cau-dai-de-nho', name, ...(invite ? { invite } : {}) })
  return p
}
const call = (p, method, path, data) => p.request.fetch(U + path, { method, data, headers: { origin: U } }).then(async r => ({ status: r.status(), data: await r.json().catch(() => null) }))
/** Đọc theo mục lục ở cuối tệp, kiểm cả mã CRC */
const unzip = (b) => {
  const end = b.lastIndexOf(Buffer.from('PK\x05\x06', 'latin1')), out = {}
  for (let at = b.readUInt32LE(end + 16), i = b.readUInt16LE(end + 10); i--;) {
    const n = b.readUInt16LE(at + 28), size = b.readUInt32LE(at + 24), head = b.readUInt32LE(at + 42), from = head + 30 + b.readUInt16LE(head + 26) + b.readUInt16LE(head + 28), body = b.subarray(from, from + size)
    if (crc32(body) !== b.readUInt32LE(at + 16)) throw new Error('crc')
    out[b.toString('utf8', at + 46, at + 46 + n)] = body; at += 46 + n + b.readUInt16LE(at + 30) + b.readUInt16LE(at + 32)
  }
  return out
}
const pack = async (p) => { const r = await p.request.get(`${U}/api/export/thu`); return r.ok() ? unzip(await r.body()) : r.status() }
const all = files => Object.keys(files).join('\n') + Object.values(files).map(b => b.toString('latin1')).join('\n')

const a = await person('An'), b = await person('Bình / "B"', (await call(a, 'POST', '/api/invite', {})).data.token), x = await person('Lạ')
const db = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } })
const write = async (p, text) => (await call(p, 'POST', '/api/letters', { kind: 'text', text, opensOn: day(5) })).data.id
/* Bản ghi thật do trình duyệt ghi, để biết tệp tải về phát được */
await a.goto(`${U}/thu`)
const tape = async (kind) => {
  const r = await a.evaluate(async (kind) => {
    const s = await navigator.mediaDevices.getUserMedia({ audio: true, video: kind === 'video' }), rec = new MediaRecorder(s, { mimeType: [`${kind}/mp4`, `${kind}/webm`].find(m => MediaRecorder.isTypeSupported(m)) }), parts = []
    rec.ondataavailable = e => parts.push(e.data); const end = new Promise(r => { rec.onstop = r }); rec.start(); await new Promise(r => setTimeout(r, 1500)); rec.stop(); await end; s.getTracks().forEach(t => t.stop())
    return { mime: rec.mimeType.split(';')[0], bytes: [...new Uint8Array(await new Blob(parts).arrayBuffer())] }
  }, kind), buf = Buffer.from(r.bytes)
  const { id, url } = (await call(a, 'POST', '/api/letters', { kind, mime: r.mime, bytes: buf.length, opensOn: day(5) })).data
  await fetch(url, { method: 'PUT', body: buf }); await call(a, 'POST', `/api/letters/${id}/seal`)
  return { id, buf, mime: r.mime }
}
ok('kho chưa có thư thì không có gói', await pack(a) === 404 && (await call(a, 'GET', '/api/export')).data.letters.opened === 0)
const t1 = await write(a, 'Lá thứ nhất: ngày mình dọn nhà.\nDòng hai.'), t2 = await write(a, 'Lá thứ hai, chỉ An mở.'), t3 = await write(b, 'Lá của Bình, An chưa mở.'), au = await tape('audio'), vi = await tape('video')
const far = await write(a, 'BIMATCHUATOINGAY'), half = (await call(a, 'POST', '/api/letters', { kind: 'audio', mime: 'audio/mp4', bytes: 9, opensOn: day(5) })).data.id
await db.from('letters').update({ opens_on: day(0) }).in('id', [t1, t2, t3, au.id, vi.id, half])
await db.from('letters').update({ sealed_at: '2026-01-02T18:30:00Z' }).eq('id', t1)
ok('tới ngày mà chưa ai mở thì chưa có gói', await pack(a) === 404 && JSON.stringify((await call(a, 'GET', '/api/export')).data.letters) === '{"opened":0,"unopened":5,"sealed":1}', (await call(a, 'GET', '/api/export')).data)
for (const id of [t1, t2, au.id, vi.id]) await call(a, 'GET', `/api/letters/${id}`)
await call(b, 'GET', `/api/letters/${t1}`); await db.from('letter_views').update({ opened_at: '2026-12-24T18:00:00Z' }).eq('letter_id', t1)
// Dấu mở giả cho lá chưa tới ngày: gói vẫn không được có lá đó
const an = (await db.from('letters').select('author').eq('id', t1).single()).data.author; await db.from('letter_views').insert({ letter_id: far, user_id: an })
const views = async () => JSON.stringify((await db.from('letter_views').select('*').in('letter_id', [t1, t2, t3, au.id, vi.id, half]).order('letter_id').order('user_id')).data), before = await views()

const A = await pack(a), J = JSON.parse(A['thu/thu.json']), of = k => J.thu.filter(v => v.loai === k)
ok('gói của An đủ ba loại, đúng số lượng', J.cua === 'An' && J.thu.length === 4 && of('thư viết').length === 2 && of('ghi âm').length === 1 && of('video').length === 1 && Object.keys(A).length === 5, J)
const l1 = J.thu.find(v => v.loi?.startsWith('Lá thứ nhất'))
ok('ngày niêm phong, ngày hẹn, lúc mở đúng giờ Việt Nam và khác tên trường', l1.ngay_niem_phong === '2026-01-03' && l1.ngay_hen_mo === day(0) && l1.luc_ban_mo === '2026-12-25T01:00:00' && l1.nguoi_viet === 'An', l1)
ok('chữ trong tệp giữ nguyên, tên tệp không trùng', A[l1.tep].toString() === 'Lá thứ nhất: ngày mình dọn nhà.\nDòng hai.' && new Set(J.thu.map(v => v.tep)).size === 4 && J.thu.every(v => A[v.tep]), Object.keys(A))
const ends = { 'audio/mp4': '.m4a', 'audio/webm': '.webm', 'video/mp4': '.mp4', 'video/webm': '.webm' }
ok('ghi âm, video y nguyên và đúng đuôi', A[of('ghi âm')[0].tep].equals(au.buf) && A[of('video')[0].tep].equals(vi.buf) && of('ghi âm')[0].tep.endsWith(ends[au.mime]) && of('video')[0].tep.endsWith(ends[vi.mime]), J.thu.map(v => v.tep))
ok('ghi âm, video tải về phát được', await a.evaluate(async list => (await Promise.all(list.map(async ([kind, mime, b64]) => { const e = document.createElement(kind); e.muted = true; e.src = URL.createObjectURL(new Blob([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], { type: mime })); await e.play(); await new Promise(r => setTimeout(r, 600)); return e.currentTime > 0.1 }))).every(Boolean), [['audio', au.mime, A[of('ghi âm')[0].tep].toString('base64')], ['video', vi.mime, A[of('video')[0].tep].toString('base64')]]).catch(e => e.message) === true)
ok('thư chưa mở và chưa tới ngày chỉ được đếm, không lộ chữ nào', J.khong_co_trong_goi.toi_ngay_ma_ban_chua_mo === 1 && J.khong_co_trong_goi.chua_toi_ngay === 1 && !all(A).includes('BIMATCHUATOINGAY') && !A['thu/thu.json'].toString().includes('An chưa mở') && !all(A).includes(far) && !all(A).includes(day(5)), J.khong_co_trong_goi)
const B = await pack(b), JB = JSON.parse(B['thu/thu.json'])
ok('Bình chỉ có lá chính Bình đã mở, dù An đã mở nhiều hơn', JB.thu.length === 1 && JB.thu[0].loi.startsWith('Lá thứ nhất') && !B['thu/thu.json'].toString().includes('chỉ An mở') && JB.khong_co_trong_goi.toi_ngay_ma_ban_chua_mo === 4, JB)
ok('tải gói không tính là mở thư', await views() === before && (await call(b, 'GET', '/api/me')).data.letters === 4)
await call(b, 'GET', `/api/letters/${t3}`); const names = Object.keys(await pack(b)); ok('tên người có ký tự lạ vẫn ra tên tệp hợp lệ', names.length === 3 && names.every(n => !/[\\:*?"<>|]/.test(n) && n.split('/').length === 2), names)
ok('người ngoài và người chưa đăng nhập không lấy được', await pack(x) === 404 && (await fetch(`${U}/api/export/thu`)).status === 401)

/* Kho không có ảnh nào vẫn tải được thư từ Cài đặt */
await a.goto(`${U}/settings`); const go = a.getByRole('link', { name: 'Tải thư' }); await go.waitFor(); await a.waitForTimeout(400); await go.scrollIntoViewIfNeeded(); if (OUT) await a.screenshot({ path: `${OUT}/m-tai-thu.png` })
const [d] = await Promise.all([a.waitForEvent('download'), go.tap()]); ok('nút Tải thư chạy khi kho chưa có ảnh', d.suggestedFilename() === 'thu-hen-ngay.zip' && Object.keys(unzip(readFileSync(await d.path()))).length === 5)
await a.waitForTimeout(600) // vừa bấm xong, nút còn đang nhún theo .btn:active
for (const w of [390, 360]) { await a.setViewportSize({ width: w, height: 800 }); ok(`không tràn ngang ở ${w}px, nút từ 44px`, await a.evaluate(() => document.documentElement.scrollWidth <= innerWidth) && (await go.boundingBox()).height >= 43.5) }
await browser.close(); console.log(bad ? `${bad} mục hỏng` : 'Tất cả đạt'); process.exitCode = bad ? 1 : 0
