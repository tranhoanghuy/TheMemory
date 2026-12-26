// Đi hết các việc chính trên trang thật. Cần npm run local, bản build đang chạy ở 4311 với .env.local.
import { randomBytes } from 'node:crypto'
import { chromium } from 'playwright-core'
import sharp from 'sharp'

const U = process.env.URL ?? 'http://localhost:4311', OUT = process.argv[2], HEIC = process.argv[3]
const browser = await chromium.launch({ channel: process.platform === 'win32' ? 'msedge' : 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : [])] })
let bad = 0, n = 0
const ok = (name, pass, extra = '') => { if (!pass) bad++; console.log(`${pass ? 'ĐẠT ' : 'HỎNG'} ${name} ${pass ? '' : extra}`) }
const shot = (p, name) => OUT && p.screenshot({ path: `${OUT}/${name}.png` })
const D = { viewport: { width: 1440, height: 900 }, colorScheme: 'light' }
const M = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'light', userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36' }
let quiet = false
async function open(opts, path = '/') {
  const ctx = await browser.newContext(opts), p = await ctx.newPage()
  p.on('pageerror', e => ok('lỗi JS', false, e.message))
  p.on('console', (m) => { if (!quiet && (m.type() === 'error' || /hydration/i.test(m.text()))) ok('console', false, m.text()) })
  await p.addInitScript(() => { localStorage.setItem('intro', '1'); localStorage.setItem('soi', '1') })
  await p.goto(U + path); await p.waitForLoadState('networkidle')
  return p
}
const srcs = ['01', '02', '03', '05', '06', '08', '09', '10', '12', '13', '16', '18']
/** Ảnh mẫu, mỗi tấm một ngày chụp và GPS riêng */
async function photo(date, gps = [16.4637, 107.5909], big = false) {
  const dms = (v) => { const d = Math.floor(v), m = Math.floor((v - d) * 60); return `${d}/1 ${m}/1 ${Math.round(((v - d) * 60 - m) * 6000)}/100` }
  n++
  const base = sharp(`public/samples/${srcs[n % srcs.length]}-hi.webp`).composite([{ input: randomBytes(48), raw: { width: 4, height: 4, channels: 3 }, left: 0, top: 0 }])
  const img = big ? sharp(randomBytes(4800 * 3600 * 3), { raw: { width: 4800, height: 3600, channels: 3 } }) : base
  const buffer = await img.withExif({ ...(date ? { IFD2: { DateTimeOriginal: date } } : {}), IFD3: { GPSLatitudeRef: 'N', GPSLatitude: dms(gps[0]), GPSLongitudeRef: 'E', GPSLongitude: dms(gps[1]) } }).jpeg({ quality: big ? 95 : 88 }).toBuffer()
  return { name: `IMG_${1000 + n}.jpg`, mimeType: 'image/jpeg', buffer }
}
const btn = (p, name) => p.getByRole('button', { name, exact: true })
const idle = p => p.waitForFunction(() => !/Đang tráng/.test(document.querySelector('.tray h2')?.textContent ?? 'Đang tráng'), null, { timeout: 120e3 })
const mail = () => `t${randomBytes(6).toString('hex')}@example.com`
const pick = (p, files) => p.locator('input[type=file]').first().setInputFiles(files)

const p = await open(D)
ok('chưa đăng nhập thì về trang đăng nhập', p.url().endsWith('/login')); await shot(p, 'login')
quiet = true
await p.getByLabel('Email').fill('khong@co.vn'); await p.getByLabel('Mật khẩu').fill('sai-mat-khau'); await btn(p, 'Đăng nhập').click()
await p.getByRole('alert').waitFor(); ok('báo sai mật khẩu', (await p.getByRole('alert').textContent()).includes('chưa đúng')); quiet = false
await btn(p, 'Chưa có tài khoản, mở kho mới').click()
await p.getByLabel('Người ấy gọi bạn là gì').fill('An'); await p.getByLabel('Email').fill(mail()); await p.getByLabel('Mật khẩu').fill('mot-cau-dai-de-nho'); await shot(p, 'signup'); await btn(p, 'Mở kho kỷ niệm').click()
await p.getByText('Tấm đầu tiên của hai đứa').waitFor(); ok('bàn trống', true); await p.waitForTimeout(600); await shot(p, 'empty')

const t0 = Date.now(); const a1 = await photo('2024:03:14 08:10:00')
await pick(p, [a1]); await p.locator('.world .slide').first().waitFor({ timeout: 30e3 }); ok('có tấm đầu tiên dưới 30 giây', Date.now() - t0 < 30e3); console.log(`     tấm đầu: ${Date.now() - t0}ms`)
await idle(p)
quiet = true
await pick(p, [a1, await photo('2024:03:14 09:00:00'), await photo('2024:03:15 09:00:00'), { name: 'ghi-am.txt', mimeType: 'text/plain', buffer: Buffer.from('không phải ảnh nào hết') }, { name: 'clip.mp4', mimeType: 'video/mp4', buffer: Buffer.from('0000ftypisom0000000000') }, ...(HEIC ? [HEIC].map(f => f) : [])].filter(f => typeof f !== 'string'))
await idle(p); await p.waitForTimeout(900); quiet = false
ok('xong thì khay tự thu gọn', await p.locator('.tray li').count() === 0); await btn(p, 'Mở khay').click(); await p.waitForTimeout(300); const tray = await p.locator('.tray').innerText(); ok('khay báo trùng, báo lỗi từng tệp', /2 tấm có sẵn|1 tấm có sẵn/.test(tray) && tray.includes('Chỉ nhận ảnh') && tray.includes('Tệp video bị hỏng'), tray); await shot(p, 'tray')
if (HEIC) { await btn(p, 'Dọn khay').click(); await pick(p, HEIC); await idle(p); await btn(p, 'Mở khay').click(); await p.waitForTimeout(300); const t = await p.locator('.tray').innerText(); ok('nhận HEIC', t.includes('Đã vào kho'), t); await shot(p, 'heic') }
await btn(p, 'Dọn khay').click()
ok('chuyến nhiều ngày có dải ngày', await p.locator('.strip button').count() === 3); await p.waitForTimeout(300); await shot(p, 'table')

// Mất mạng giữa chừng, đóng trang, mở lại
quiet = true
const cdp = await p.context().newCDPSession(p); await cdp.send('Network.enable')
await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 20, downloadThroughput: 5e6, uploadThroughput: 1.6e6 })
const big = await photo('2024:03:15 10:00:00', undefined, true); console.log(`     ảnh lớn: ${(big.buffer.length / 1e6).toFixed(1)}MB`)
await pick(p, [big]); await p.waitForFunction(() => Number(document.querySelector('.tray [role=progressbar]')?.getAttribute('aria-valuenow')) > 45, null, { timeout: 60e3 }); await shot(p, 'develop')
await cdp.send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 }); await p.waitForTimeout(1500)
ok('báo mất mạng', (await p.locator('.tray').innerText()).includes('Mất mạng')); await shot(p, 'offline')
await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 })
const seen = []; p.on('request', r => { if (r.method() === 'PUT') seen.push(new URL(r.url()).searchParams.get('partNumber')) })
await p.reload(); await p.locator('.tray').waitFor(); await idle(p); await btn(p, 'Mở khay').click(); await p.waitForTimeout(300)
ok('mở lại trang thì tải tiếp phần còn thiếu', !seen.includes('1') && seen.length > 0 && (await p.locator('.tray').innerText()).includes('Đã vào kho'), `${seen.join()} | ${await p.locator('.tray').innerText()}`); quiet = false
await btn(p, 'Dọn khay').click(); await p.waitForTimeout(900)

// Xem, viết, sửa, xóa
await btn(p, 'Thấy cả bàn').click(); await p.waitForTimeout(900)
const count = await p.locator('.world .slide').count(); ok('đủ tấm trên bàn', count === 4 + (HEIC ? 0 : 0), String(count))
const b = await p.locator('.world .slide').first().boundingBox(); await p.mouse.move(b.x + 20, b.y + 40); await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 4 }); await p.waitForTimeout(900); await shot(p, 'loupe')
await p.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await p.waitForTimeout(1200); await shot(p, 'open')
await btn(p, 'Viết ghi chú').click(); await p.getByLabel('Viết gì đó cho tấm này').fill('Mưa cả ngày, mà chẳng ai muốn về.'); await shot(p, 'note-form'); await btn(p, 'Lưu ghi chú').click()
await p.locator('.viewer .note p').waitFor(); ok('lưu ghi chú', (await p.locator('.viewer .note').first().innerText()).includes('Mưa cả ngày')); await p.waitForTimeout(300); await shot(p, 'noted')
await btn(p, 'Sửa ngày, nơi chụp').click(); await p.locator('#place').fill('Đồi Vọng Cảnh'); await p.locator('#alt').fill('Sông Hương nhìn từ trên đồi'); await shot(p, 'edit-form'); await btn(p, 'Lưu ngày, nơi chụp').click()
ok('sửa nơi chụp', await p.locator('.viewer .info').getByText('Đồi Vọng Cảnh').waitFor({ timeout: 5000 }).then(() => true, () => false))
await btn(p, 'Sửa ngày, nơi chụp').click(); await btn(p, 'Xóa tấm này').click(); await p.getByText('Đã xóa tấm này').waitFor(); await p.waitForTimeout(1800); await shot(p, 'undo')
ok('xóa thì rời bàn', await p.locator('.world .slide').count() === count - 1 && await p.locator('dialog[open]').count() === 0)
await p.getByRole('button', { name: /Hoàn tác/ }).click(); await p.waitForTimeout(1600); ok('hoàn tác', await p.locator('.world .slide').count() === count)

// Chuyến dài
const trip = []; for (let d = 1; d <= 4; d++) for (let i = 0; i < 17; i++) trip.push(await photo(`2025:06:0${d} ${String(7 + Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? 30 : 10}:00`))
const t1 = Date.now(); await pick(p, trip); await p.waitForTimeout(1500); await shot(p, 'many'); await idle(p); console.log(`     68 tấm: ${((Date.now() - t1) / 1000).toFixed(1)}s`)
await btn(p, 'Xem ngay').click(); await p.waitForTimeout(1500)
ok('chuyến dài: 60 tấm tiêu biểu, 4 ngày', await p.locator('.world .slide').count() === 60 && await p.locator('.strip button').count() === 5); await shot(p, 'trip')
await p.evaluate(() => { window.S = 0; const o = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (...a) { window.S++; return o.apply(this, a) } })
await p.locator('.strip button').nth(1).click(); await p.waitForTimeout(1200); ok('chưa bật thì không có tiếng nào', await p.evaluate(() => window.S) === 0)
await p.evaluate(() => localStorage.setItem('sound', '1')); await p.locator('.strip button').nth(3).click(); await p.waitForTimeout(1200); ok('bật thì đổi ngày có đúng 3 tiếng', await p.evaluate(() => window.S) === 3, await p.evaluate(() => window.S)); await p.evaluate(() => localStorage.removeItem('sound'))
await p.locator('.strip button').nth(2).click(); await p.waitForTimeout(1500); ok('bày một ngày', await p.locator('.world .slide').count() === 17); await shot(p, 'trip-day')
// Đổi ngày: ô ngày sáng ngay, bấm liên tục không để lại tấm lạc, chạm tấm đang rơi vẫn mở
const days = p.locator('.strip button'), slow = r => setTimeout(() => r.continue().catch(() => {}), 1200)
await p.route(/reels\/view/, slow); await days.nth(3).click(); await p.waitForTimeout(80); const lit = await days.nth(3).getAttribute('aria-current'); await p.waitForTimeout(500); const told = await p.locator('.wait[role=status]').innerText(); await shot(p, 'doi-ngay-cho'); ok('mạng chậm: ô ngày sáng ngay và có chữ báo', lit === 'true' && told === 'Đang bày Ngày 3', [lit, told].join()); await p.unroute(/reels\/view/, slow); await p.waitForTimeout(1500)
for (const n of [1, 2, 3, 4, 2, 1, 4, 3]) { await days.nth(n).click(); await p.waitForTimeout(70) } await p.waitForTimeout(250); await shot(p, 'doi-ngay-giua'); await p.waitForTimeout(1600)
const calm = await p.evaluate(() => ({ ghost: document.querySelectorAll('.ghost').length, n: document.querySelectorAll('.world .slide').length, run: document.querySelector('.world').getAnimations({ subtree: true }).filter(a => a.playState === 'running').length, off: [...document.querySelectorAll('.world .slide > *')].filter(e => getComputedStyle(e).transform !== 'none').length, day: document.querySelector('.strip [aria-current=true]').textContent }))
ok('bấm đổi ngày liên tục: không tấm lạc', !calm.ghost && calm.n === 17 && !calm.run && !calm.off && calm.day.startsWith('Ngày 3'), JSON.stringify(calm))
await Promise.all([p.waitForSelector('.ghost', { state: 'attached' }), days.nth(1).click()]); const fall = await p.locator('.bench > .world:not(.ghost) .slide').first().boundingBox(); await p.mouse.click(fall.x + fall.width / 2, fall.y + fall.height / 2); ok('chạm tấm đang được đặt xuống vẫn mở', await p.locator('.viewer[open]').waitFor({ timeout: 2000 }).then(() => true, () => false)); await p.keyboard.press('Escape'); await p.waitForTimeout(900)
await btn(p, 'Đổi cuộn').click(); await p.locator('.side li').first().waitFor(); await p.getByLabel('Tên cuộn đang bày').fill('Huế, mùa sen'); await btn(p, 'Lưu tên').click(); const renamed = await p.locator('.side li').first().getByText('Huế, mùa sen').waitFor({ timeout: 10000 }).then(() => true, () => false); await shot(p, 'drawer')
ok('đổi tên cuộn', renamed); await btn(p, 'Đóng').click()
await btn(p, 'Vào phòng tối').click(); await p.waitForTimeout(500); await shot(p, 'trip-dark'); await btn(p, 'Bật đèn bàn').click()

// Người ấy, trên điện thoại
await p.goto(`${U}/settings`); await p.waitForLoadState('networkidle'); await btn(p, 'Tạo lời mời').click(); const link = await p.locator('#link').inputValue(); await shot(p, 'settings')
const q = await open(M, link.replace(U, '')); await q.getByText('An rủ bạn giữ kỷ niệm chung').waitFor(); await shot(q, 'm-invite')
await q.getByLabel('Người ấy gọi bạn là gì').fill('Bình'); await q.getByLabel('Email').fill(mail()); await q.getByLabel('Mật khẩu').fill('mot-cau-dai-de-nho'); await btn(q, 'Vào kho với An').tap()
await q.locator('.world .slide').first().waitFor(); await q.waitForTimeout(1000); await shot(q, 'm-table'); ok('điện thoại bày 20 tấm', await q.locator('.world .slide').count() === 20)
ok('không tràn ngang', await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
const small = await q.evaluate(() => [...document.querySelectorAll('button:not(.slide), a')].filter(e => e.checkVisibility()).filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.width < 44 || r.height < 44) }).map(e => e.textContent)); ok('nút từ 44px', !small.length, small.join())
{ // Script chạy sớm bày bàn trước Vue nhưng không được sửa style mà Vue sẽ nhận lại, không thì lệch hydration
  const p = await (await q.context().browser().newContext({ ...M, serviceWorkers: 'block', storageState: await q.context().storageState() })).newPage(); await p.route('**/_nuxt/**', r => r.request().resourceType() === 'script' ? r.abort() : r.continue())
  const sent = /class="world[^>]*?style="([^"]*)"/.exec(await (await p.goto(U)).text())?.[1], w = await p.locator('.world').evaluate(e => ({ style: e.getAttribute('style'), seen: getComputedStyle(e).visibility, at: getComputedStyle(e).transform }))
  ok('chưa có JS: bàn đã bày, style của Vue còn nguyên', !!sent && w.style === sent && w.seen === 'visible' && w.at !== 'none', JSON.stringify([sent, w])); await p.context().close()
}
await q.locator('.strip button').nth(1).tap(); await q.waitForTimeout(1300); await shot(q, 'm-day')
const c = await q.locator('.world .slide').first().boundingBox(); await q.touchscreen.tap(c.x + c.width / 2, c.y + c.height / 2); await q.waitForTimeout(1300); await shot(q, 'm-open')
await btn(q, 'Viết ghi chú').tap(); await q.getByLabel('Viết gì đó cho tấm này').fill('Ngày đó mình còn chưa quen nhau lâu.'); await shot(q, 'm-note'); await btn(q, 'Lưu ghi chú').tap(); await q.waitForTimeout(600); await shot(q, 'm-noted')
ok('ghi chú của người thứ hai', (await q.locator('.viewer .note.right').innerText()).includes('Bình'))
await btn(q, 'Về bàn sáng').tap(); await q.waitForTimeout(900); await q.locator('.strip button').first().tap(); await q.waitForTimeout(1200)
await q.evaluate(() => { document.documentElement.dataset.theme = 'dark' }); await q.waitForTimeout(300); await shot(q, 'm-toi'); await q.evaluate(() => { delete document.documentElement.dataset.theme })
await q.setViewportSize({ width: 360, height: 740 }); await q.waitForTimeout(500); await shot(q, 'm-360'); ok('màn 360px không tràn', await q.evaluate(() => [...document.querySelectorAll('.hud .btn, .phone-nav > *')].filter(e => e.checkVisibility()).every(e => e.getBoundingClientRect().right <= innerWidth)))
await btn(q, 'Tùy chọn').tap(); await q.waitForTimeout(300); await shot(q, 'm-tuy-chon'); await q.getByRole('link', { name: 'Xem đủ 68 tấm trong Kho phim' }).tap(); await q.waitForURL(/kho#r-/); await q.locator('.tile').first().waitFor(); await q.waitForTimeout(900)
const land = await q.evaluate(() => { const r = document.getElementById(location.hash.slice(1)).getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom), innerHeight] }); ok('nút xem đủ dẫn tới đúng cuộn', land[0] < land[2] * .6 && land[1] > 150, land.join()); await shot(q, 'm-kho')
await q.setViewportSize({ width: 390, height: 844 }); await q.goBack(); await q.locator('.world .slide').first().waitFor(); await q.waitForTimeout(900); await q.locator('.strip button').nth(1).tap(); await q.waitForTimeout(1300); const c2 = await q.locator('.world .slide').first().boundingBox(); await q.touchscreen.tap(c2.x + c2.width / 2, c2.y + c2.height / 2); await q.waitForTimeout(1300)
// Ghi chú rất dài của cả hai: đọc được tới cuối, không đè lên ảnh
const long = 'Mưa cả ngày mà chẳng ai muốn về. '.repeat(121).slice(0, 4000), fits = (x, side) => x.evaluate((side) => {
  const n = document.querySelector('.viewer .note.' + side), b = n.querySelector('button')?.getBoundingClientRect(), photo = document.querySelector('.stage').getBoundingClientRect(), r = n.getBoundingClientRect()
  const box = [n.querySelector('p'), document.querySelector('.words')].find(e => e.scrollHeight > e.clientHeight + 4 && getComputedStyle(e).overflowY === 'auto')
  if (box) box.scrollTop = box.scrollHeight
  const end = document.createRange(); end.selectNodeContents(n.querySelector('p')); const last = [...end.getClientRects()].at(-1).bottom
  return { scroll: !!box, last: Math.round(last), h: innerHeight, over: innerWidth < 1024 ? Math.round(document.querySelector('.step').getBoundingClientRect().top - Math.max(...[...document.querySelectorAll('.photo')].filter(e => e.style.opacity !== '0').map(e => e.getBoundingClientRect().bottom))) : r.left >= photo.right || r.right <= photo.left ? 0 : -1, b: b && Math.round(b.bottom) }
}, side)
await btn(q, 'Sửa ghi chú').tap(); await q.getByLabel('Viết gì đó cho tấm này').fill(long); await btn(q, 'Lưu ghi chú').tap(); await q.waitForTimeout(700); await shot(q, 'm-note-dai')
const f1 = await fits(q, 'right'); ok('điện thoại: ghi chú 4000 ký tự đọc được tới cuối', f1.scroll && f1.last <= f1.h && f1.over >= 0, JSON.stringify(f1)); await btn(q, 'Sửa ghi chú').tap(); await q.keyboard.press('Escape'); await q.waitForTimeout(300)
await p.goto(U); await p.locator('.world .slide').first().waitFor(); await p.waitForTimeout(900); const own = await q.locator('.viewer h2').first().innerText(); await p.goto(`${U}/?cuon=${await q.evaluate(() => new URLSearchParams(location.search).get('cuon') ?? '')}&ngay=2025-06-01`); await p.locator('.world .slide').first().waitFor(); await p.waitForTimeout(900); await p.locator('.world .slide').first().focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(1200); await shot(p, 'note-dai')
const f2 = await fits(p, 'right'); ok('máy tính: ghi chú 4000 ký tự cuộn trong cột, không đè ảnh', f2.scroll && f2.last <= f2.h && f2.over === 0, JSON.stringify([own, f2])); await p.keyboard.press('Escape')
await btn(q, 'Về bàn sáng').tap(); await q.waitForTimeout(1200); await btn(q, 'Đổi cuộn').tap(); await q.locator('.side li').first().waitFor(); await q.waitForTimeout(600); await shot(q, 'm-drawer')
await p.goto(`${U}/settings`); await btn(p, 'Đăng xuất').click(); await p.waitForURL(/login/); await p.goto(U); ok('đăng xuất', p.url().endsWith('/login'))
await browser.close(); console.log(bad ? `${bad} mục hỏng` : 'Tất cả đạt'); process.exitCode = bad ? 1 : 0
