// Cuộn phim chờ tráng, hai người. Cần bản build đang chạy ở 4311. Chạy: node --env-file=.env.local tests/cho.mjs [thư mục ảnh chụp]
import { randomBytes } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { chromium } from 'playwright-core'
import sharp from 'sharp'

const U = process.env.URL ?? 'http://localhost:4311', OUT = process.argv[2], env = process.env
const browser = await chromium.launch({ channel: process.platform === 'win32' ? 'msedge' : 'chrome' })
let bad = 0
const ok = (name, pass, extra = '') => { if (!pass) bad++; console.log(`${pass ? 'ĐẠT ' : 'HỎNG'} ${name} ${pass ? '' : JSON.stringify(extra)}`) }
const shot = (p, name) => OUT && p.screenshot({ path: `${OUT}/${name}.png` })
const btn = (p, name) => p.getByRole('button', { name, exact: true })
const person = async (name, invite, opts = {}) => {
  const c = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, colorScheme: 'light', ...opts }), p = await c.newPage()
  p.on('pageerror', e => ok('lỗi JS', false, e.message)); p.on('console', m => /hydrat/i.test(m.text()) && ok('hydration', false, m.text()))
  await p.addInitScript(() => { localStorage.setItem('intro', '1'); localStorage.setItem('soi', '1') })
  await p.request.post(`${U}/api/auth/signup`, { data: { email: `t${randomBytes(6).toString('hex')}@example.com`, password: 'mot-cau-dai-de-nho', name, ...(invite ? { invite } : {}) }, headers: { origin: U } })
  return p
}
let n = 0
const pics = (k, day) => Promise.all(Array.from({ length: k }, async (_, i) => ({ name: `${day}-${i}.jpg`, mimeType: 'image/jpeg', buffer: await sharp(`public/samples/${String(++n % 15 + 1).padStart(2, '0')}-sm.webp`).resize(700 + n).withExif({ IFD2: { DateTimeOriginal: `${day} 10:${10 + i}:00` } }).jpeg().toBuffer() })))
const add = async (p, files) => { await p.locator('input[type=file]').first().setInputFiles(files); await btn(p, 'Xem ngay').waitFor({ timeout: 40000 }) }
const p = await person('An'), invite = (await (await p.request.post(`${U}/api/invite`, { data: {}, headers: { origin: U } })).json()).token, q = await person('Bình', invite, { viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1 })

// Bàn còn trống
await p.goto(U); await p.waitForLoadState('networkidle'); await add(p, await pics(4, '2025:06:01')); await shot(p, 'khay')
await btn(p, 'Để sáng mai cùng xem').tap(); await p.getByText('4 tấm đang chờ, mở lúc 8:00').waitFor(); await p.waitForTimeout(900); await shot(p, 'cho-trong')
ok('cất rồi thì bàn không lộ tấm nào', await p.locator('.slide').count() === 0 && await btn(p, 'Xem ngay').count() === 0)
await q.goto(U); await q.waitForLoadState('networkidle'); ok('người kia thấy cuộn đang chờ, không thấy ảnh', await q.getByText('4 tấm đang chờ').isVisible() && await q.locator('.slide').count() === 0); await shot(q, 'cho-may-tinh')
await btn(q, 'Mở sớm').click(); await q.waitForTimeout(250); await shot(q, 'hoi'); await btn(q, 'Để tới sáng').click(); await q.waitForTimeout(200); ok('đổi ý thì vẫn chờ', await btn(q, 'Mở sớm').isVisible())
await btn(q, 'Mở sớm').click(); await q.locator('dialog[open]').getByRole('button', { name: 'Mở sớm' }).click(); await q.waitForTimeout(700); await shot(q, 'dang-mo'); await q.locator('.world .slide').nth(3).waitFor({ timeout: 5000 }); await q.waitForTimeout(700); await shot(q, 'da-mo')
ok('mở xong thì bày đủ lên bàn, hết nhắc', await q.locator('.world .slide').count() === 4 && await q.locator('.roll').count() === 0 && await q.locator('dialog[open]').count() === 0)
await p.reload(); await p.waitForLoadState('networkidle'); ok('người còn lại biết ai mở sớm và vẫn có lần mở của mình', await p.getByText('Bình đã mở sớm cuộn 4 tấm').isVisible()); await p.waitForTimeout(500); await shot(p, 'ban-kia-mo')
await btn(p, 'Mở cuộn phim').tap(); await p.waitForTimeout(150); await p.locator('.scene').tap(); await p.waitForTimeout(900); ok('chạm để bỏ qua', await p.locator('.roll').count() === 0 && await p.locator('dialog[open]').count() === 0)

// Bàn đã có ảnh, và tới giờ
await add(p, await pics(3, '2025:07:09')); await btn(p, 'Để sáng mai cùng xem').tap(); await p.getByText('3 tấm đang chờ').waitFor(); await p.waitForTimeout(1200); await shot(p, 'cho-co-anh')
const top = await p.evaluate(() => { const r = document.querySelector('.roll').getBoundingClientRect(), t = document.querySelector('.world h1').getBoundingClientRect(); return [r.bottom, t.top, r.right] }); ok('dải chờ không đè lên tên cuộn, không tràn', top[0] <= top[1] && top[2] <= 390, top)
await p.goto(`${U}/kho`); await p.waitForLoadState('networkidle'); ok('kho phim không lộ cuộn chờ', !(await p.locator('.rolls').innerText()).includes('9/7'))
const admin = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } }), id = (await (await p.request.get(`${U}/api/rolls`)).json())[0].id
{ // Biết mã cũng không sửa được tấm đang chờ; tấm đã mở đi cùng lượt thì vẫn đổi
  const seen = () => admin.from('memories').select('id, place, place_from').eq('roll_id', id).eq('waiting', true).order('id').then(r => r.data), before = await seen()
  const open = (await (await q.request.get(`${U}/api/memories`)).json()).items[0].id
  const place = async ids => (await (await q.request.post(`${U}/api/memories/bulk`, { data: { do: 'place', ids, place: 'Chỗ không được ghi' }, headers: { origin: U } })).json()).count
  const alone = await place([before[0].id]), mixed = await place([...before.map(m => m.id), open]), after = await seen()
  ok('sửa nơi chụp bỏ qua tấm đang chờ', before.length === 3 && alone === 0 && mixed === 1 && JSON.stringify(after) === JSON.stringify(before), { alone, mixed, before, after })
}
await admin.from('rolls').update({ opens_at: new Date(Date.now() - 6e4).toISOString() }).eq('id', id)
await p.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' }); await p.goto(U); await p.getByText('Cuộn 3 tấm đã tráng xong').waitFor(); await p.waitForTimeout(500); await shot(p, 'toi-gio')
await btn(p, 'Mở cuộn phim').tap(); await p.getByRole('heading', { name: '9/7/2025' }).waitFor({ timeout: 5000 }); ok('tới giờ thì mở thẳng; giảm chuyển động thì không diễn', await p.locator('.world .slide').count() === 3)
await browser.close(); console.log(bad ? `${bad} mục hỏng` : 'Tất cả đạt'); process.exitCode = bad ? 1 : 0
