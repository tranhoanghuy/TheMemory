// Takeout, chia sẻ, tải toàn bộ kho, sao lưu, ngoại tuyến. Cần bản build ở 4311. Chạy: node --env-file=.env.local tests/them.mjs [thư mục ảnh chụp]
import { execFileSync, spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import sharp from 'sharp'

const U = process.env.URL ?? 'http://localhost:4311', OUT = process.argv[2], tmp = mkdtempSync(join(tmpdir(), 'them-'))
const browser = await chromium.launch({ channel: process.platform === 'win32' ? 'msedge' : 'chrome' })
let bad = 0
const ok = (name, pass, extra = '') => { if (!pass) bad++; console.log(`${pass ? 'ĐẠT ' : 'HỎNG'} ${name} ${pass ? '' : JSON.stringify(extra)}`) }
const shot = (p, name) => OUT && p.screenshot({ path: `${OUT}/${name}.png`, fullPage: true })
const btn = (p, name) => p.getByRole('button', { name, exact: true })
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'light', acceptDownloads: true }), p = await ctx.newPage()
p.on('pageerror', e => ok('lỗi JS', false, e.message)); await p.addInitScript(() => { localStorage.setItem('intro', '1'); localStorage.setItem('soi', '1') })
const call = (method, path, data) => p.request.fetch(U + path, { method, data, headers: { origin: U } }).then(async r => ({ status: r.status(), data: await r.json().catch(() => null) }))
await call('POST', '/api/auth/signup', { email: `t${randomBytes(6).toString('hex')}@example.com`, password: 'mot-cau-dai-de-nho', name: 'An' })

/* Hai ZIP kiểu Google: ảnh mất EXIF, JSON của một tấm nằm ở ZIP kia */
const pic = i => sharp({ create: { width: 900, height: 600, channels: 3, background: `hsl(${i * 47},55%,45%)` } }).composite([{ input: Buffer.from(`<svg width="900" height="600"><text x="60" y="340" font-size="200" fill="#fff">${i} ${randomBytes(2).toString('hex')}</text></svg>`) }]).jpeg().toBuffer()
const side = (iso, lat, lng) => JSON.stringify({ photoTakenTime: { timestamp: String(Date.parse(iso) / 1000) }, geoData: { latitude: lat, longitude: lng } })
const A = join(tmp, 'a/Takeout/Google Photos/Hue'), B = join(tmp, 'b/Takeout/Google Photos/Hue'); mkdirSync(A, { recursive: true }); mkdirSync(B, { recursive: true })
for (let i = 1; i <= 4; i++) writeFileSync(join(A, `IMG_${i}.jpg`), await pic(i))
writeFileSync(join(A, 'IMG_1(1).jpg'), await pic(9)); writeFileSync(join(A, 'metadata.html'), 'x'); writeFileSync(join(A, 'hong.jpg'), 'không phải ảnh')
for (let i = 1; i <= 3; i++) writeFileSync(join(A, `IMG_${i}.jpg.supplemental-metadata.json`), side(`2019-07-0${i}T18:30:00Z`, 16.4637, 107.5909))
writeFileSync(join(A, 'IMG_1.jpg.supplemental-metadata(1).json'), side('2021-02-10T05:00:00Z', 11.9404, 108.4583)); writeFileSync(join(B, 'IMG_4.jpg.json'), side('2019-07-02T05:00:00Z', 16.4637, 107.5909))
for (const d of ['a', 'b']) execFileSync('zip', ['-qr', `../${d}.zip`, 'Takeout'], { cwd: join(tmp, d) })
writeFileSync(join(tmp, 'cut.zip'), readFileSync(join(tmp, 'a.zip')).subarray(0, 3000))

const zips = ['a.zip', 'b.zip'].map(f => join(tmp, f)), file = p.locator('input[type=file]').first()
await p.goto(`${U}/settings`); await p.waitForLoadState('networkidle'); await file.setInputFiles([...zips, join(tmp, 'cut.zip')])
await p.getByText('Đã thêm 5 tấm').waitFor({ timeout: 40000 }); await btn(p, 'Mở khay').click(); await p.waitForTimeout(300); const tray = await p.locator('.tray').innerText(); await btn(p, 'Thu gọn').click(); await shot(p, 'takeout')
ok('ZIP: đủ ảnh, báo tệp lạ, ảnh hỏng, ZIP hỏng', tray.includes('2 tấm chưa thêm được') && tray.includes('1 tệp khác') && tray.includes('Tệp ZIP bị hỏng'), tray)
await btn(p, 'Xem tấm lỗi').click(); ok('xem riêng danh sách lỗi', await p.locator('.tray li').count() === 2)
const all = (await call('GET', '/api/memories')).data.items, dates = all.map(m => m.date).sort()
ok('ngày và nơi lấy từ JSON, đúng giờ Việt Nam', dates.join() === '2019-07-02T01:30:00,2019-07-02T12:00:00,2019-07-03T01:30:00,2019-07-04T01:30:00,2021-02-10T12:00:00' && all.every(m => m.place), all.map(m => [m.date, m.place]))
await btn(p, 'Dọn khay').click(); await file.setInputFiles(zips); await p.getByText('5 tấm có sẵn nên bỏ qua').waitFor({ timeout: 30000 }); ok('chọn lại ZIP thì bỏ qua tấm đã có', true); await btn(p, 'Dọn khay').click()

/* Tạm dừng */
const many = join(tmp, 'nhieu'); mkdirSync(many); for (let i = 0; i < 24; i++) writeFileSync(join(many, `t${i}.jpg`), await pic(i + 20))
execFileSync('zip', ['-qr', '../nhieu.zip', '.'], { cwd: many }); await file.setInputFiles(join(tmp, 'nhieu.zip')); await btn(p, 'Tạm dừng').click(); await p.waitForTimeout(1500)
const n1 = (await call('GET', '/api/memories')).data.total; await p.waitForTimeout(1500); const n2 = (await call('GET', '/api/memories')).data.total
ok('tạm dừng thì đứng yên', n1 === n2 && n1 < 29 && await p.getByText('Đang tạm dừng').isVisible(), [n1, n2]); await btn(p, 'Tải tiếp').click(); await p.getByText('Đã thêm 24 tấm').waitFor({ timeout: 40000 }); ok('tải tiếp thì đủ', (await call('GET', '/api/memories')).data.total === 29); await btn(p, 'Dọn khay').click()

/* Tải toàn bộ kho */
await call('PUT', `/api/memories/${all.find(m => m.date?.startsWith('2021')).id}/note`, { text: 'Lạnh mà vui' })
await p.reload(); await p.waitForLoadState('networkidle'); await shot(p, 'cai-dat')
const [d] = await Promise.all([p.waitForEvent('download'), p.getByRole('link', { name: 'Tải năm 2021' }).click()]); const zip = join(tmp, 'x.zip'); await d.saveAs(zip)
ok('ZIP một năm mở được, đủ mã kiểm', spawnSync('unzip', ['-t', zip], { encoding: 'utf8' }).stdout.includes('No errors'))
ok('ảnh gốc y nguyên, xếp theo tháng', execFileSync('unzip', ['-p', zip, '2021/02/2021-02-10_IMG_1(1).jpg']).equals(readFileSync(join(A, 'IMG_1(1).jpg'))))
ok('kèm ghi chú', JSON.parse(execFileSync('unzip', ['-p', zip, '2021/ghi-chu.json']))[0].ghi_chu[0].loi === 'Lạnh mà vui')

/* Sao lưu */
const to = join(tmp, 'sao'), run = (...a) => spawnSync(process.execPath, ['scripts/backup.mjs', to, ...a], { encoding: 'utf8', timeout: 60000 })
const b1 = run(), b2 = run(), b3 = run('--verify'); ok('sao lưu, chạy lại không chép thừa, đối chiếu tốt', b1.status === 0 && b2.stdout.includes('Chép mới 0 tệp') && b3.status === 0, [b1.stdout, b1.stderr.slice(0, 500), b2.stdout, b3.stderr.slice(0, 300)])
const one = execFileSync('find', [join(to, 'tep'), '-name', 'original'], { encoding: 'utf8' }).split('\n')[0], raw = readFileSync(one); raw[raw.length >> 1] ^= 255; writeFileSync(one, raw)
const b4 = run('--verify'); ok('bản sao hỏng một byte thì phát hiện', b4.status === 1 && b4.stderr.includes('bị hỏng'), b4.stderr)

/* Chia sẻ */
await p.goto(`${U}/kho`); await p.locator('.tile').first().waitFor(); await btn(p, 'Chọn nhiều').click(); await p.locator('.tile').nth(0).click(); await p.locator('.tile').nth(1).click(); await btn(p, 'Chia sẻ').click()
await p.getByLabel('Tên người xem sẽ thấy').fill('Cho mẹ'); await p.waitForTimeout(200); await shot(p, 'chia-se'); await btn(p, 'Tạo link chia sẻ').click(); const link = await p.locator('#share-link').inputValue()
const guest = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })).newPage(); let seen = ''
guest.on('response', async (r) => { if (r.url().endsWith('/api/shares/view')) seen += await r.text().catch(() => '') })
await guest.goto(link); await guest.locator('.tile').first().waitFor(); await guest.waitForTimeout(600); await shot(guest, 'm-xem')
ok('người ngoài xem đúng 2 tấm, không lộ nơi chụp, ghi chú, tên tệp', await guest.locator('.tile').count() === 2 && !/Lạnh|Đà Lạt|Huế|IMG_|original|notes|place/.test(seen), seen.slice(0, 400))
const pub = await guest.evaluate(async () => { const r = await fetch('/api/shares/view', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: location.hash.slice(1) }) }); return (await r.json()).items[0].hi })
const meta = await sharp(Buffer.from(await (await fetch(pub)).arrayBuffer())).metadata(); ok('ảnh chia sẻ không còn EXIF', !meta.exif && !meta.xmp)
await guest.locator('.tile').first().tap(); await guest.waitForTimeout(900); await shot(guest, 'm-xem-mo'); ok('không tràn ngang', await guest.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
ok('người ngoài không vào được phần khác', (await guest.request.get(`${U}/api/shares`)).status() === 401 && (await guest.request.get(`${U}/api/export/2021`)).status() === 401)
await p.goto(`${U}/settings`); await p.waitForLoadState('networkidle'); await btn(p, 'Thu hồi link Cho mẹ').click(); await p.getByText('Chưa có link nào').waitFor()
await guest.reload(); ok('thu hồi thì hết xem được', await guest.getByText('Link này đã hết hạn').waitFor({ timeout: 8000 }).then(() => true, () => false))

/* Ngoại tuyến và cài như ứng dụng */
await p.goto(`${U}/`); await p.waitForLoadState('networkidle'); await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForFunction(() => navigator.serviceWorker.controller)
await p.goto(`${U}/kho`); await p.locator('.tile').first().waitFor(); await p.locator('.tile').nth(1).click(); await p.waitForTimeout(1500); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(1200)
const cdp = await ctx.newCDPSession(p), man = await cdp.send('Page.getAppManifest'), stop = await cdp.send('Page.getInstallabilityErrors'); ok('cài được như ứng dụng', !man.errors.length && stop.installabilityErrors.every(x => x.errorId === 'in-incognito'), [man.errors, stop.installabilityErrors])
await ctx.setOffline(true); await p.goto(`${U}/`).catch(() => {}); await p.locator('.tile').first().waitFor({ timeout: 10000 }).catch(() => {}); await p.waitForTimeout(500); await shot(p, 'ngoai-tuyen')
ok('trang ngoại tuyến không báo nhầm là có mạng', await p.getByRole('heading', { name: 'Chưa kết nối được' }).isVisible()); ok('mất mạng vẫn xem được tấm mở gần đây', p.url().endsWith('/offline') && await p.locator('.tile img').evaluateAll(l => l.length === 2 && l.every(i => i.naturalWidth > 0)), [p.url(), await p.locator('.tile').count()])
await ctx.setOffline(false)

/* Nhận ảnh từ nút Chia sẻ của Android: gửi đúng biểu mẫu mà hệ điều hành gửi */
await p.goto(`${U}/thu`); await p.waitForLoadState('networkidle'); const shared = (await pic(77)).toString('base64')
await p.evaluate((b64) => { const f = document.createElement('form'); f.method = 'POST'; f.action = '/nhan-anh'; f.enctype = 'multipart/form-data'; const i = document.createElement('input'); i.type = 'file'; i.name = 'files'; const t = new DataTransfer(); t.items.add(new File([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], 'từ điện thoại.jpg', { type: 'image/jpeg' })); i.files = t.files; f.append(i); document.body.append(f); f.submit() }, shared)
ok('ảnh chia sẻ từ điện thoại tự vào hàng tải', await p.getByText('Đã thêm 1 tấm').waitFor({ timeout: 15000 }).then(() => true, () => false))
await p.goto(`${U}/settings`); await p.waitForLoadState('networkidle'); await btn(p, 'Đăng xuất').click(); await p.waitForURL('**/login'); ok('đăng xuất thì xóa ảnh cất trên máy', await p.evaluate(async () => !(await caches.has('recent')) && !localStorage.getItem('names')))
await browser.close(); rmSync(tmp, { recursive: true }); console.log(bad ? `${bad} mục hỏng` : 'Tất cả đạt'); process.exitCode = bad ? 1 : 0
