// Chuyến sắp tới, tấm của chuyến, hai phía, trở lại nơi cũ. Cần npm run local và bản build đang chạy với .env.local.
import { randomBytes } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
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
  p.on('console', m => { if (/hydration/i.test(m.text())) ok('lệch hydration', false, m.text()) })
  await p.addInitScript(() => { localStorage.setItem('intro', '1'); localStorage.setItem('soi', '1') })
  return p
}
const btn = (p, name) => p.getByRole('button', { name, exact: true })
const mail = () => `c${randomBytes(6).toString('hex')}@example.com`, api = (p, path, o) => p.request.fetch(U + path, { headers: { origin: U }, ...o })
const json = async (p, path, o) => (await api(p, path, o)).json()
async function photo(date, gps) {
  n++
  const buffer = await sharp(`public/samples/${String(n % 9 + 1).padStart(2, '0')}-hi.webp`).composite([{ input: randomBytes(48), raw: { width: 4, height: 4, channels: 3 }, left: 0, top: 0 }]).withExif({ IFD2: { DateTimeOriginal: date }, ...(gps ? { IFD3: { GPSLatitudeRef: 'N', GPSLatitude: `${Math.floor(gps[0])}/1 ${Math.round(gps[0] % 1 * 60)}/1 0/1`, GPSLongitudeRef: 'E', GPSLongitude: `${Math.floor(gps[1])}/1 ${Math.round(gps[1] % 1 * 60)}/1 0/1` } } : {}) }).jpeg({ quality: 85 }).toBuffer()
  return { name: `IMG_${5000 + n}.jpg`, mimeType: 'image/jpeg', buffer }
}
async function add(p, dates, gps) { await p.locator('input[type=file]').first().setInputFiles(await Promise.all(dates.map(d => photo(d, gps)))); await btn(p, 'Xem ngay').waitFor({ timeout: 90e3 }) }
const until = async (f, ms = 8000) => { const end = Date.now() + ms; for (;;) { const v = await f(); if (v || Date.now() > end) return v; await new Promise(r => setTimeout(r, 150)) } }
const settle = p => p.waitForTimeout(700)

const HUE = [16.46, 107.59], HANOI = [21.03, 105.85], password = 'mot-cau-dai-de-nho'
const exif = d => d.replaceAll('-', ':'), day = k => new Date(Date.now() + 7 * 3600e3 + k * 864e5).toISOString().slice(0, 10)
const an = await person({ ...D, serviceWorkers: 'block' }); await api(an, '/api/auth/signup', { method: 'POST', data: { email: mail(), password, name: 'An' } })
await an.goto(U + '/chuyen-di', { waitUntil: 'networkidle' })

/* ---------- chuyến sắp tới ---------- */
await btn(an, 'Lên chuyến mới').click(); await an.locator('#plan-name').fill('Đi Đà Lạt'); await an.locator('#plan-from').fill(day(12)); ok('ngày về tự theo ngày đi', await an.locator('#plan-to').inputValue() === day(12)); await an.locator('#plan-to').fill(day(15)); await shot(an, 'd2-len-lich'); await btn(an, 'Lên lịch').click()
ok('chuyến hiện ở Sắp tới, đếm đúng ngày', await until(() => an.locator('.soon').getByText('Còn 12 ngày').isVisible())); ok('kho trống vẫn mời thêm ảnh', await an.getByText('Chưa có chuyến nào').isVisible())
const plan = (await json(an, '/api/plans'))[0], put = (id, data) => api(an, '/api/plans/' + id, { method: 'PUT', data })
ok('ngày về trước ngày đi bị từ chối', (await put(plan.id, { title: 'x', starts: day(5), ends: day(4) })).status() === 422); ok('lên lịch cho chuyến đã qua bị từ chối', (await api(an, '/api/plans', { method: 'POST', data: { title: 'x', starts: day(-5), ends: day(-1) } })).status() === 422)
ok('tên trống bị từ chối', (await put(plan.id, { title: '  ', starts: day(1), ends: day(2) })).status() === 422)
await an.getByRole('button', { name: 'Sửa chuyến Đi Đà Lạt' }).click(); await btn(an, 'Bỏ chuyến này').click(); ok('bỏ được lịch', await until(async () => !(await json(an, '/api/plans')).length)); await btn(an, 'Hoàn tác').click(); ok('hoàn tác trả lại lịch', await until(() => an.locator('.soon').getByText('Đi Đà Lạt').isVisible()))
const trip = await json(an, '/api/plans', { method: 'POST', data: { title: 'Về Huế', starts: day(-2), ends: day(2) } }); ok('đang trong ngày đi thì nói đang đi', trip.wait === 0, trip)
await add(an, [exif(day(-5)) + ' 09:00:00', exif(day(-3)) + ' 22:00:00', exif(day(-2)) + ' 07:00:00', exif(day(-1)) + ' 09:00:00'])
let reels = await json(an, '/api/reels'); const planned = reels.find(r => r.id === trip.id)
ok('ảnh trong ngày đi tự vào chuyến, mang tên đã đặt', planned?.title === 'Về Huế' && planned.total === 2, reels.map(r => [r.title, r.total, r.first]))
ok('ảnh tối hôm trước không lẫn vào', reels.length === 3, reels.map(r => [r.title, r.total, r.first])); ok('có ảnh rồi thì rời khỏi Sắp tới', !(await json(an, '/api/plans')).some(p => p.id === trip.id))
const inTrip = (await json(an, '/api/memories?reel=' + trip.id)).items.map(m => m.id), gone = await json(an, '/api/memories/bulk', { method: 'POST', data: { do: 'move', ids: inTrip, title: 'Chỗ khác' } })
ok('chuyển hết ảnh đi thì lịch hiện lại', (await json(an, '/api/plans')).some(p => p.id === trip.id)); await api(an, '/api/memories/bulk', { method: 'POST', data: { do: 'back', was: gone.was } })
ok('hoàn tác thì nối lại đúng chuyến', (await json(an, '/api/reels')).find(r => r.id === trip.id)?.total === 2 && !(await json(an, '/api/plans')).some(p => p.id === trip.id))
await an.goto(U + '/chuyen-di', { waitUntil: 'networkidle' }); await settle(an); await shot(an, 'd2-sap-toi')

/* ---------- hai người, một chuyến Huế ---------- */
await add(an, ['2025:03:12 09:00:00', '2025:03:12 15:00:00', '2025:03:13 08:00:00', '2025:03:13 11:00:00'], HUE)
const hue = (await json(an, '/api/reels')).find(r => r.first?.startsWith('2025-03')), more = p => json(p, '/api/reels/' + hue.id + '/more'), pick = (p, memory, seen = true) => api(p, '/api/reels/' + hue.id + '/pick', { method: 'PUT', data: { memory, seen } })
let ids = (await json(an, '/api/memories?reel=' + hue.id)).items.map(m => m.id); const alone = await more(an)
ok('một mình thì chưa có tấm của chuyến, hai phía', alone.pick === null && !alone.sides.length && alone.echo === null && (await pick(an, ids[0])).status() === 409, alone)
const token = (await json(an, '/api/invite', { method: 'POST', data: {} })).token, binh = await person(M); await api(binh, '/api/auth/signup', { method: 'POST', data: { email: mail(), password, name: 'Bình', invite: token } })
await binh.goto(U, { waitUntil: 'networkidle' })
// 09:02 gần 09:00; 11:00:00 trùng từng giây là ảnh gửi qua lại; 15:30 cách quá xa
await add(binh, ['2025:03:12 09:02:00', '2025:03:12 15:30:00', '2025:03:13 11:00:00', '2025:03:13 08:00:40'], HUE)
const items = (await json(an, '/api/memories?reel=' + hue.id)).items; ids = items.map(m => m.id); const an1 = items.filter(m => m.by === 0).map(m => m.id), binh1 = items.filter(m => m.by === 1).map(m => m.id)
ok('ảnh hai người vào chung một chuyến', ids.length === 8, ids.length)
const m1 = await more(an); ok('hai phía: đúng hai lúc, bỏ ảnh trùng giây và lúc cách xa', m1.sides.length === 2 && m1.sides.map(s => s.gap).join() === '120,40', m1.sides.map(s => [s.a.date, s.b.date, s.gap]))
ok('chưa ai chọn', m1.pick && !m1.pick.mine && !m1.pick.done)

/* ---------- tấm của chuyến ---------- */
await an.goto(U + '/chuyen-di/' + hue.id, { waitUntil: 'networkidle' }); await an.locator('.picks').waitFor(); await settle(an); await shot(an, 'd2-chuyen')
await btn(an, 'Chọn tấm của bạn').click(); await an.locator('.tile[data-id="' + an1[1] + '"]').click(); ok('hỏi lại trước khi chọn', await an.getByText('Trước lúc đó bạn vẫn đổi được').isVisible()); await settle(an); await shot(an, 'd2-chon'); await btn(an, 'Chọn tấm này').click()
ok('chọn xong thì đợi người kia', await until(() => an.getByText('Đợi Bình chọn').isVisible())); await settle(an); await shot(an, 'd2-doi')
const b0 = await api(binh, '/api/reels/' + hue.id + '/more'), raw = JSON.stringify((await b0.json()).pick); ok('người kia chỉ biết là đã chọn, không lộ tấm nào', raw === '{"mine":null,"done":true,"theirs":null}', raw)
ok('đổi tấm được khi chưa mở', (await pick(an, an1[2])).ok() && (await more(an)).pick.mine.id === an1[2]); ok('tấm ngoài chuyến bị từ chối', (await pick(an, inTrip[0])).status() === 404)
await binh.goto(U + '/chuyen-di/' + hue.id, { waitUntil: 'networkidle' }); await binh.locator('.picks').waitFor(); ok('điện thoại báo người kia đã chọn', await binh.getByText('An đã chọn rồi').isVisible()); await settle(binh); await shot(binh, 'd2-dt-chuyen')
await btn(binh, 'Chọn tấm của bạn').click(); await binh.locator('.tile[data-id="' + binh1[0] + '"]').click(); ok('nói rõ là mở luôn', await binh.getByText('không đổi được nữa').isVisible()); await btn(binh, 'Chọn tấm này').click()
ok('đủ hai người thì cùng mở', await until(async () => await binh.locator('.picks.opened img').count() === 2)); await binh.waitForTimeout(1200); await shot(binh, 'd2-dt-mo')
const o1 = (await more(an)).pick, o2 = (await more(binh)).pick; ok('hai người thấy như nhau', o1.mine.id === an1[2] && o1.theirs.id === binh1[0] && o2.mine.id === binh1[0] && o2.theirs.id === an1[2])
ok('mở rồi thì khóa', (await pick(an, an1[0])).status() === 409 && (await pick(binh, binh1[1])).status() === 409)
await an.reload({ waitUntil: 'networkidle' }); await an.locator('.picks.opened').waitFor(); await an.waitForTimeout(1200); await shot(an, 'd2-mo')
await an.locator('.picks button').nth(1).click(); await an.locator('dialog.viewer[open]').waitFor(); ok('bấm vào là xem được tấm đó', await until(async () => /trên 8$/.test(await an.locator('.count').innerText()))); await settle(an); await btn(an, 'Về chuyến đi').click(); await settle(an); ok('đóng lại thì con trỏ về đúng chỗ', await an.evaluate(() => !!document.activeElement?.closest('.picks')))
await api(binh, '/api/memories/' + binh1[0], { method: 'PATCH', data: { deleted: true } }); const lost = await more(binh); ok('tấm đã chọn bị xóa thì được chọn lại', lost.pick.mine === null && (await pick(binh, binh1[1])).ok() && (await more(an)).pick.theirs.id === binh1[1], lost.pick); await api(binh, '/api/memories/' + binh1[0], { method: 'PATCH', data: { deleted: false } })
await an.locator('.sides button').first().click(); await an.locator('dialog.viewer[open]').waitFor(); await settle(an); ok('bấm ảnh ở Hai phía cũng mở được', await an.locator('.count').innerText() !== ''); await an.keyboard.press('Escape'); await settle(an)

/* ---------- trở lại nơi cũ ---------- */
await add(an, ['2023:06:01 09:00:00', '2023:06:02 09:00:00', '2023:06:03 09:00:00'], HUE); await add(an, ['2024:06:01 09:00:00', '2024:06:02 09:00:00'], HANOI)
reels = await json(an, '/api/reels'); const first = reels.find(r => r.first?.startsWith('2023')), hanoi = reels.find(r => r.first?.startsWith('2024')), e = (await more(an)).echo
ok('lần hai đặt cạnh lần đầu', e?.nth === 2 && e.times === 2 && e.other.id === first.id && e.there.length === 3 && e.here.length === 4, e && [e.nth, e.times, e.here.length, e.there.length])
ok('nơi khác thì không ghép', (await json(an, '/api/reels/' + hanoi.id + '/more')).echo === null); ok('lần đầu cũng biết là đã quay lại', (await json(an, '/api/reels/' + first.id + '/more')).echo?.other.id === hue.id)
await an.goto(U + '/chuyen-di/' + hue.id, { waitUntil: 'networkidle' }); await an.locator('.echo').scrollIntoViewIfNeeded(); await settle(an); ok('nói cách nhau bao lâu', (await an.locator('.echo').innerText()).includes('1 năm 9 tháng'), await an.locator('.echo').innerText()); await shot(an, 'd2-tro-lai')
await an.locator('.echo button').first().click(); await an.waitForURL('**/chuyen-di/' + first.id + '**'); ok('bấm ảnh lần trước thì sang chuyến đó và mở ảnh', await until(() => an.locator('dialog.viewer[open]').count(), 12000)); await an.keyboard.press('Escape')

/* ---------- người kia chọn trong lúc mình đang chọn ---------- */
await an.goto(U + '/chuyen-di/' + first.id, { waitUntil: 'networkidle' }); await an.locator('.picks').waitFor(); const fids = (await json(an, '/api/memories?reel=' + first.id)).items.map(m => m.id), pick1 = data => api(binh, '/api/reels/' + first.id + '/pick', { method: 'PUT', data })
await pick1({ memory: fids[0], seen: false }); await btn(an, 'Chọn tấm của bạn').click(); await an.locator('.tile[data-id="' + fids[1] + '"]').click(); ok('trang cũ chưa biết người kia vừa chọn', await an.getByText('Trước lúc đó bạn vẫn đổi được').isVisible()); await btn(an, 'Chọn tấm này').click()
ok('vừa đổi thì hỏi lại, chưa khóa', await until(() => an.getByText('Người ấy vừa chọn xong').isVisible()) && await an.locator('dialog[open]').getByText('Bình đã chọn rồi. Bạn chọn xong').isVisible() && (await json(an, '/api/reels/' + first.id + '/more')).pick.mine === null); await settle(an); await shot(an, 'd2-hoi-lai')
await btn(an, 'Chọn tấm này').click(); ok('bấm lần nữa thì mở', await until(() => an.locator('.picks.opened').isVisible()))

/* ---------- chuyến có lịch không nuốt ảnh ở nhà; sửa ngày giữa chuyến ---------- */
const nb = await json(an, '/api/plans', { method: 'POST', data: { title: 'Ninh Bình', starts: day(1), ends: day(2) } }); ok('chỉnh được lịch của chuyến vừa về', (await put(nb.id, { title: 'Ninh Bình', starts: day(-60), ends: day(-59) })).ok())
await an.goto(U + '/chuyen-di', { waitUntil: 'networkidle' }); await add(an, [exif(day(-60)) + ' 10:00:00', exif(day(-59)) + ' 16:00:00'], [20.25, 105.97]); for (const k of [-58, -57, -56, -55]) await add(an, [exif(day(k)) + ' 19:00:00'], HANOI)
reels = await json(an, '/api/reels'); const home = reels.find(r => r.last?.startsWith(day(-55))); ok('ảnh ở nhà mấy tối sau không vào chuyến có lịch', reels.find(r => r.id === nb.id)?.total === 2 && home?.id !== nb.id && home?.total === 4, reels.map(r => [r.title ?? r.place, r.total, r.first]))
await an.goto(U + '/chuyen-di/' + trip.id, { waitUntil: 'networkidle' }); await btn(an, 'Sửa ngày đi').click(); await an.locator('#plan-to').fill(day(4)); await settle(an); await shot(an, 'd2-sua-ngay'); await btn(an, 'Lưu lịch').click(); ok('sửa được ngày về khi đã có ảnh', await until(async () => (await json(an, '/api/reels/' + trip.id + '/more')).plan?.ends === day(4)))
await settle(an); await btn(an, 'Sửa ngày đi').click(); await btn(an, 'Bỏ lịch').click(); ok('bỏ lịch thì ảnh vẫn còn', await until(async () => (await json(an, '/api/reels/' + trip.id + '/more')).plan === null) && (await json(an, '/api/reels')).find(r => r.id === trip.id)?.total === 2)
const lone = reels.find(r => r.total === 1 && !r.title); ok('buổi lẻ chưa đặt tên thì không kể là lần thứ mấy', (await json(an, '/api/reels/' + lone.id + '/more')).echo === null)
n++; const plain = { name: 'khong-ngay.jpg', mimeType: 'image/jpeg', buffer: await sharp('public/samples/01-sm.webp').composite([{ input: randomBytes(48), raw: { width: 4, height: 4, channels: 3 }, left: 0, top: 0 }]).jpeg().toBuffer() }
await an.goto(U + '/chuyen-di', { waitUntil: 'networkidle' }); await an.locator('input[type=file]').first().setInputFiles([plain]); await btn(an, 'Xem ngay').waitFor({ timeout: 60e3 }); const undated = (await json(an, '/api/reels')).find(r => r.kind === 'undated'); ok('cuộn chưa rõ ngày không mời chọn tấm của chuyến', !!undated && (await json(an, '/api/reels/' + undated.id + '/more')).pick === null)

/* ---------- hỏng mạng, màn hẹp, hàng rào ---------- */
await an.route('**/more', r => r.fulfill({ status: 500, json: {} })); await an.goto(U + '/chuyen-di/' + hue.id, { waitUntil: 'networkidle' }); ok('phần kể thêm hỏng thì ảnh vẫn xem được', await an.locator('.tile').count() === 8 && await an.getByText('Chưa tải được phần kể thêm').isVisible()); await an.unroute('**/more'); await btn(an, 'Thử lại').click(); ok('thử lại thì có', await until(() => an.locator('.picks').isVisible()))
await binh.setViewportSize({ width: 360, height: 740 }); await binh.goto(U + '/chuyen-di/' + hue.id, { waitUntil: 'networkidle' }); await binh.locator('.echo').scrollIntoViewIfNeeded(); await settle(binh); ok('không tràn ngang ở 360px', await binh.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await shot(binh, 'd2-dt-tro-lai'); await binh.goto(U + '/chuyen-di', { waitUntil: 'networkidle' }); ok('trang danh sách cũng không tràn', await binh.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await shot(binh, 'd2-dt-luoi')
const la = await person(D); await api(la, '/api/auth/signup', { method: 'POST', data: { email: mail(), password, name: 'Lạ' } })
const tries = [await api(la, '/api/reels/' + hue.id + '/more'), await api(la, '/api/plans/' + plan.id, { method: 'DELETE' }), await api(la, '/api/plans/' + plan.id, { method: 'PUT', data: { title: 'x', starts: day(1), ends: day(2) } })]
ok('kho khác không đọc, sửa, bỏ được', tries.every(r => r.status() === 404) && !(await json(la, '/api/plans')).length && (await pick(la, an1[0])).status() >= 400, tries.map(r => r.status()))
if (process.env.SUPABASE_URL) {
  const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY, { auth: { persistSession: false } }), who = mail(); await db.auth.signUp({ email: who, password }); const direct = await db.from('trip_picks').select('*')
  ok('gọi thẳng database không đọc được tấm đang giữ kín', !!direct.error, direct)
}
console.log(bad ? bad + ' mục hỏng' : 'Tất cả đạt'); await browser.close(); process.exit(bad ? 1 : 0)
