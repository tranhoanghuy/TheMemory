// Mới từ người kia: vào kho, thêm ảnh, viết ghi chú. Cần npm run local, bản build đang chạy ở 4311 với .env.local.
import { randomBytes } from 'node:crypto'
import { chromium } from 'playwright-core'
import sharp from 'sharp'

const U = process.env.URL ?? 'http://localhost:4311', OUT = process.argv[2]
const browser = await chromium.launch({ channel: process.platform === 'win32' ? 'msedge' : 'chrome' })
let bad = 0, n = 0
const ok = (name, pass, extra = '') => { if (!pass) bad++; console.log(`${pass ? 'ĐẠT ' : 'HỎNG'} ${name} ${pass ? '' : JSON.stringify(extra)}`) }
const shot = (p, name) => OUT && p.screenshot({ path: `${OUT}/${name}.png` })
const M = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'light', userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36' }
const D = { viewport: { width: 1440, height: 900 }, colorScheme: 'light' }
async function person(opts) {
  const p = await (await browser.newContext(opts)).newPage()
  p.setDefaultTimeout(15e3)
  p.on('pageerror', e => ok('lỗi JS', false, e.message))
  await p.addInitScript(() => { localStorage.setItem('intro', '1'); localStorage.setItem('soi', '1') })
  return p
}
const btn = (p, name) => p.getByRole('button', { name, exact: true }), card = p => p.locator('aside.news')
const mail = () => `m${randomBytes(6).toString('hex')}@example.com`, api = (p, path, o) => p.request.fetch(U + path, { headers: { origin: U }, ...o })
async function photo(date) {
  n++
  const buffer = await sharp(`public/samples/${String(n % 9 + 1).padStart(2, '0')}-hi.webp`).composite([{ input: randomBytes(48), raw: { width: 4, height: 4, channels: 3 }, left: 0, top: 0 }]).withExif({ IFD2: { DateTimeOriginal: date } }).jpeg({ quality: 85 }).toBuffer()
  return { name: `IMG_${3000 + n}.jpg`, mimeType: 'image/jpeg', buffer }
}
async function add(p, dates) { await p.locator('input[type=file]').first().setInputFiles(await Promise.all(dates.map(photo))); await btn(p, 'Xem ngay').waitFor({ timeout: 60e3 }) }
const home = async (p) => { const asked = p.waitForResponse(r => r.url().endsWith('/api/news')); await p.goto(U); await asked; await p.waitForTimeout(500) }

const an = await person(M), A = { email: mail(), password: 'mot-cau-dai-de-nho', name: 'An' }
await an.goto(`${U}/login`); ok('trang đăng nhập nói đây là gì', await an.getByText('Nơi hai người giữ chung').isVisible())
await api(an, '/api/auth/signup', { method: 'POST', data: A }); await home(an)
ok('mới một mình thì không báo gì', await card(an).count() === 0)
ok('điện thoại không khuyên kéo thả', !(await an.locator('.ask').innerText()).includes('kéo'))
await add(an, ['2025:03:01 09:00:00', '2025:07:10 09:00:00'])
ok('khay nói ảnh nằm ở mấy cuộn', (await an.locator('.tray').innerText()).includes('2 cuộn'), await an.locator('.tray').innerText())
const token = (await (await api(an, '/api/invite', { method: 'POST', data: {} })).json()).token

const binh = await person(D)
await api(binh, '/api/auth/signup', { method: 'POST', data: { email: mail(), password: A.password, name: 'Bình', invite: token } }); await home(binh)
ok('người mới vào không bị kể chuyện cũ', await card(binh).count() === 0)
await home(an); ok('báo người kia đã vào kho', (await card(an).innerText()).includes('Bình vừa vào kho'), await card(an).innerText().catch(() => 'không có')); await shot(an, 'moi-vao-kho')
await btn(an, 'Biết rồi').tap(); await an.waitForTimeout(400); await home(an); ok('biết rồi thì thôi báo', await card(an).count() === 0)

await add(binh, ['2025:07:10 09:02:00', '2025:07:10 10:00:00', '2025:09:02 08:00:00']); await btn(binh, 'Dọn khay').click()
const shown = (await (await api(an, '/api/reels/view')).json()).items[0].id, long = 'Hôm đó lạnh mà vẫn đòi đi thuyền.'
ok('người kia viết ghi chú', (await api(binh, `/api/memories/${shown}/note`, { method: 'PUT', data: { text: long } })).ok())
await home(an); const said = await card(an).innerText().catch(() => 'không có')
ok('báo thêm ảnh và ghi chú trong một câu', said.includes('Bình vừa thêm 3 tấm và viết cho 1 tấm'), said); ok('chưa gợi chuyện cũ cùng lúc', await an.locator('aside.recall').count() === 0); await shot(an, 'moi-the')
ok('nút từ 44px', await card(an).locator('button').evaluateAll(l => l.every(b => b.offsetHeight >= 44)))
await home(binh); ok('không báo chuyện của chính mình', await card(binh).count() === 0)

await btn(an, 'Để sau').tap(); await an.waitForTimeout(200); ok('để sau thì cất đi', await card(an).count() === 0)
await home(an); ok('lần mở sau vẫn nhắc', await card(an).count() === 1)
await btn(an, 'Xem').tap(); const sheet = an.locator('dialog[open]'); await sheet.waitFor(); await an.waitForTimeout(500); await shot(an, 'moi-mo')
ok('đủ ghi chú và 3 tấm', (await sheet.innerText()).includes(long) && await sheet.locator('.film img').count() === 3, await sheet.innerText())
ok('ảnh hiện được', await sheet.locator('img').evaluateAll(l => l.every(i => i.complete && i.naturalWidth > 0)))
await sheet.locator('.film button').first().tap(); await an.waitForURL(/cuon=/); ok('chạm vào thì bày cuộn đó', await sheet.count() === 0)
await home(an); ok('xem rồi thì thôi báo', await card(an).count() === 0)

// Gửi chậm: bắt đầu gửi trước lúc người kia xem tin, gửi xong sau đó thì vẫn phải được báo
const slow = await photo('2025:09:02 09:00:00'), post = async (path, data) => (await api(binh, path, { method: 'POST', data })).json(), up = await post('/api/uploads', { name: slow.name, size: slow.buffer.length, key: randomBytes(8).toString('hex') })
await home(an); ok('đang gửi dở thì chưa báo', await card(an).count() === 0); await api(an, '/api/news/seen', { method: 'POST', data: { until: new Date().toISOString() } })
await fetch((await post(`/api/uploads/${up.id}/parts`, { parts: [1] })).urls[0], { method: 'PUT', body: slow.buffer }); const got = await post(`/api/uploads/${up.id}/complete`, {})
await home(an); const late = await card(an).innerText().catch(() => 'không có'); ok('gửi xong sau lúc xem thì vẫn được báo', !!got.memory && late.includes('Bình vừa thêm 1 tấm'), [late, got])
await api(an, '/api/news/seen', { method: 'POST', data: { until: new Date().toISOString() } }); await home(an); ok('báo rồi thì thôi', await card(an).count() === 0)
await api(binh, `/api/memories/${got.memory?.id}`, { method: 'PATCH', data: { favorite: true } }); await api(binh, `/api/memories/${got.memory?.id}`, { method: 'PATCH', data: { deleted: true } }); await api(binh, `/api/memories/${got.memory?.id}`, { method: 'PATCH', data: { deleted: false } }); await home(an); ok('sửa hay khôi phục ảnh cũ thì không thành ảnh mới', await card(an).count() === 0)

// Nhiều quá thì nói còn bao nhiêu
for (let i = 1; i <= 14; i++) await api(binh, `/api/memories/${shown}/comments`, { method: 'POST', data: { text: `Câu số ${i}` } })
await home(an); await btn(an, 'Xem').tap(); await sheet.waitFor(); await an.waitForTimeout(400); const all = await sheet.innerText(); ok('chỉ hiện một phần thì nói còn bao nhiêu', await sheet.locator('.notes li').count() === 12 && all.includes('Còn 2 bình luận nữa'), all.slice(-200)); await shot(an, 'moi-con-nua')

// Tấm chờ tráng không được lộ trước giờ
const before = await (await api(binh, '/api/memories?size=200')).json(), mine = JSON.stringify(before).match(/[0-9a-f-]{36}/g)
await add(binh, ['2025:11:11 11:00:00']); await btn(binh, 'Để sáng mai cùng xem').click(); await btn(binh, 'Để sáng mai cùng xem').waitFor({ state: 'detached' })
const hush = await (await api(an, '/api/news')).text(); ok('tấm chờ tráng không bị lộ', mine.length > 0 && (hush === '' || hush === 'null'), hush.slice(0, 200))

const lone = await browser.newContext(); ok('chưa đăng nhập thì không hỏi được', (await lone.request.get(`${U}/api/news`)).status() === 401)
ok('mốc ở tương lai bị từ chối', (await api(an, '/api/news/seen', { method: 'POST', data: { until: '2999-01-01T00:00:00.000Z' } })).status() === 422)
const jar = (await an.context().cookies()).find(c => c.name.startsWith('news-')); ok('mốc xem là cookie riêng của máy, trang không đọc được', jar?.httpOnly === true)
await an.setViewportSize({ width: 360, height: 740 }); await home(an); ok('không tràn ngang ở 360px', await an.evaluate(() => document.documentElement.scrollWidth <= innerWidth))

console.log(bad ? `${bad} mục hỏng` : 'Tất cả đạt'); await browser.close(); process.exit(bad ? 1 : 0)
