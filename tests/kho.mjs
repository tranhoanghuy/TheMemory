// Kho phim trên trình duyệt. Cần bản build đang chạy ở 4311 với .env.local.
import { randomBytes } from 'node:crypto'
import { chromium } from 'playwright-core'
import sharp from 'sharp'

const U = process.env.URL ?? 'http://localhost:4311', OUT = process.argv[2]
const browser = await chromium.launch({ channel: process.platform === 'win32' ? 'msedge' : 'chrome' })
let bad = 0
const ok = (name, pass, extra = '') => { if (!pass) bad++; console.log(`${pass ? 'ĐẠT ' : 'HỎNG'} ${name} ${pass ? '' : extra}`) }
const shot = (p, name) => OUT && p.screenshot({ path: `${OUT}/${name}.png` })
const btn = (p, name) => p.getByRole('button', { name, exact: true })
async function open(opts) {
  const ctx = await browser.newContext({ colorScheme: 'light', ...opts }), p = await ctx.newPage()
  p.on('pageerror', e => ok('lỗi JS', false, e.message)); p.on('console', (m) => { if ((m.type() === 'error' && !m.text().includes('ERR_INTERNET_DISCONNECTED')) || /hydration/i.test(m.text())) ok('console', false, m.text()) })
  await p.addInitScript(() => { localStorage.setItem('intro', '1'); localStorage.setItem('soi', '1') })
  return p
}
const srcs = ['01', '02', '03', '05', '06', '08', '09', '10', '12', '13', '16', '18']
let n = 0
async function photo(date, lat, lng) {
  const dms = (v) => { const d = Math.floor(v), m = Math.floor((v - d) * 60); return `${d}/1 ${m}/1 ${Math.round(((v - d) * 60 - m) * 6000)}/100` }
  n++
  const buffer = await sharp(`public/samples/${srcs[n % 12]}-sm.webp`).composite([{ input: randomBytes(48), raw: { width: 4, height: 4, channels: 3 }, left: 0, top: 0 }])
    .withExif({ IFD2: { DateTimeOriginal: date }, IFD3: { GPSLatitudeRef: 'N', GPSLatitude: dms(lat), GPSLongitudeRef: 'E', GPSLongitude: dms(lng) } }).jpeg({ quality: 85 }).toBuffer()
  return { name: `IMG_${2000 + n}.jpg`, mimeType: 'image/jpeg', buffer }
}
const email = `t${randomBytes(6).toString('hex')}@example.com`, password = 'mot-cau-dai-de-nho'
const p = await open({ viewport: { width: 1440, height: 900 } })
await p.goto(`${U}/login`); await p.waitForLoadState('networkidle')
await btn(p, 'Chưa có tài khoản, mở kho mới').click(); await p.getByLabel('Người ấy gọi bạn là gì').fill('An'); await p.getByLabel('Email').fill(email); await p.getByLabel('Mật khẩu').fill(password); await btn(p, 'Mở kho kỷ niệm').click()
await p.getByText('Tấm đầu tiên của hai đứa').waitFor(); await p.goto(`${U}/kho`); ok('kho trống', await p.getByText('Kho chưa có cuộn nào').isVisible())
const files = []
for (let d = 1; d <= 4; d++) for (let i = 0; i < 20; i++) files.push(await photo(`2025:06:0${d} ${String(8 + Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? 30 : 10}:00`, 16.4637, 107.5909))
for (let i = 0; i < 9; i++) files.push(await photo(`2024:12:2${i % 3} 10:0${i}:00`, 11.9404, 108.4583))
await p.waitForLoadState('networkidle'); await p.locator('input[type=file]').first().setInputFiles(files.sort(() => Math.random() - 0.5))
await p.waitForFunction(() => /^Đã thêm 89/.test(document.querySelector('.tray h2')?.textContent ?? ''), null, { timeout: 120e3 }); await btn(p, 'Dọn khay').click()
await p.waitForFunction(() => /80 tấm/.test(document.querySelector('.rolls section')?.textContent ?? '')); await p.waitForTimeout(1200)
ok('89 tấm lên lộn xộn thành đúng 2 cuộn', await p.locator('.rolls section').count() === 2, await p.locator('.head').allInnerTexts()); await shot(p, 'kho')
ok('chỉ vẽ đoạn gần màn hình, đúng chỗ', await p.locator('.tile').count() > 40)
await p.locator('.tile').nth(3).click(); await p.waitForTimeout(1500); await p.context().setOffline(true); await btn(p, 'Yêu thích').last().click(); await p.locator('.notice').waitFor(); await p.waitForTimeout(100); ok('mất mạng thì trả dấu lại, lời báo không bị màn xem ảnh che', await p.evaluate(() => { const n = document.querySelector('.notice'), r = n.getBoundingClientRect(); return n.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) }) && await btn(p, 'Yêu thích').last().getAttribute('aria-pressed') === 'false'); await p.context().setOffline(false)
ok('mở tấm, lướt được cả cuộn', (await p.locator('.count').innerText()).includes('Tấm 4 trên 80'), await p.locator('.count').innerText()); await shot(p, 'kho-open')
await btn(p, 'Yêu thích').last().click(); await p.waitForTimeout(500); await shot(p, 'kho-thich'); await p.keyboard.press('Escape'); await p.waitForTimeout(1500); ok('đóng thì về đúng ô', await p.evaluate(() => document.activeElement?.classList.contains('tile')))
await p.getByRole('searchbox').fill('da lat thang 12'); await p.getByText('9 tấm khớp').waitFor(); await p.waitForTimeout(700); ok('tìm không dấu', await p.locator('.tile').count() === 9); await shot(p, 'kho-tim')
await p.getByRole('searchbox').fill('zzz'); await p.getByText('Không có tấm nào khớp').waitFor(); await p.getByRole('searchbox').fill(''); await p.locator('.rolls section').first().waitFor(); await p.waitForTimeout(800)
ok('cuộn đã có tên thì không mời đặt tên', await p.locator('section:has(h2) .name').count() === await p.locator('.rolls section').count()); await p.locator('.name').first().click(); await p.getByLabel(/^Tên cho cuộn/).fill('Đi trốn'); await btn(p, 'Lưu tên cuộn').click(); await p.locator('.rolls h2').getByText('Đi trốn').first().waitFor(); ok('đặt tên cuộn ngay trong kho', await p.locator('section:has(h2) .name').count() === await p.locator('.rolls section').count() - 1)
await btn(p, 'Yêu thích').first().click(); await p.getByText('1 tấm khớp bộ lọc').waitFor(); ok('lọc yêu thích', true); await btn(p, 'Yêu thích').first().click(); await p.locator('.rolls section').first().waitFor()
await p.keyboard.press('/'); ok('phím / để tìm', await p.evaluate(() => document.activeElement?.classList.contains('find'))); await p.waitForTimeout(600)
await btn(p, 'Chọn nhiều').click(); await p.locator('.tile').nth(0).click(); await p.locator('.tile').nth(11).click({ modifiers: ['Shift'] })
ok('Shift để chọn một dải', (await p.locator('.acts strong').innerText()) === 'Đã chọn 12 tấm'); await shot(p, 'kho-chon')
await btn(p, 'Việc khác').click(); await btn(p, 'Sửa ngày, nơi chụp').click(); await p.locator('#many-place').fill('Đại Nội'); await btn(p, 'Lưu nơi chụp').click(); await p.getByText('Đã sửa nơi chụp của 12 tấm').waitFor(); await p.waitForTimeout(900)
ok('sửa nơi chụp nhiều tấm', (await p.locator('.tile').first().getAttribute('aria-label')).includes('Đại Nội'))
await btn(p, 'Chọn nhiều').click(); await p.locator('.tile').nth(0).click(); await p.locator('.tile').nth(1).click(); await btn(p, 'Chuyển cuộn').click(); await p.waitForTimeout(200); await shot(p, 'kho-chuyen'); await p.locator('#new-reel').fill('Sáng đầu tiên'); await btn(p, 'Mở cuộn mới').click()
await p.getByRole('heading', { name: 'Sáng đầu tiên' }).waitFor(); ok('chuyển sang cuộn mới', await p.locator('.rolls section').count() === 3)
await p.getByRole('button', { name: /Hoàn tác/ }).click(); await p.getByText('Đã trả về như cũ').waitFor(); await p.waitForTimeout(700); ok('hoàn tác chuyển cuộn', await p.locator('.rolls section').count() === 2)
await btn(p, 'Chọn nhiều').click(); await p.locator('.tile').nth(0).click(); await p.locator('.tile').nth(1).click(); await btn(p, 'Chuyển cuộn').click(); await p.locator('#new-reel').fill('Sáng đầu tiên'); await btn(p, 'Mở cuộn mới').click(); await p.getByRole('heading', { name: 'Sáng đầu tiên' }).waitFor()
await p.waitForTimeout(1200); await btn(p, 'Chọn nhiều').click(); await p.locator('section', { hasText: 'Đà Lạt' }).getByRole('button', { name: 'Chọn cả cuộn' }).click(); await btn(p, 'Xóa 9 tấm').click(); await p.getByText('Đã xóa 9 tấm').waitFor(); await p.waitForTimeout(900); ok('xóa cả cuộn', await p.locator('.rolls section').count() === 2)
await p.getByRole('button', { name: /Hoàn tác/ }).click(); ok('hoàn tác', await p.locator('.rolls section').nth(2).waitFor({ timeout: 10000 }).then(() => true, () => false))
await btn(p, 'Chọn nhiều').click(); await p.locator('.tile').nth(5).click(); await btn(p, 'Xóa 1 tấm').click(); await p.waitForTimeout(900); await p.goto(`${U}/thung-rac`); await p.locator('.tile').first().waitFor(); await p.waitForLoadState('networkidle')
await btn(p, 'Chọn hết').click(); await p.waitForTimeout(400); await shot(p, 'rac'); await btn(p, 'Xóa hẳn 1 tấm').click(); await p.locator('dialog[open]').getByRole('button', { name: 'Xóa hẳn 1 tấm' }).click(); await p.getByText('Thùng rác đang trống').waitFor(); ok('xóa hẳn có hỏi lại', true)
const q = await open({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
await q.goto(`${U}/login`); await q.waitForLoadState('networkidle'); await q.getByLabel('Email').fill(email); await q.getByLabel('Mật khẩu').fill(password); await btn(q, 'Đăng nhập').tap(); await q.locator('.world .slide').first().waitFor(); await q.waitForTimeout(600); await shot(q, 'm-ban')
await q.getByRole('link', { name: 'Kho phim' }).tap(); await q.locator('.tile').first().waitFor(); await q.waitForTimeout(900); await shot(q, 'm-kho')
ok('không tràn ngang', await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
await btn(q, 'Chọn nhiều').tap(); await q.locator('.tile').nth(1).tap(); await q.waitForTimeout(300); await shot(q, 'm-chon')
await browser.close(); console.log(bad ? `${bad} mục hỏng` : 'Tất cả đạt'); process.exitCode = bad ? 1 : 0
