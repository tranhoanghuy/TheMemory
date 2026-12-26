// Chuyến đi: lưới bìa, xem theo ngày, đổi bìa, bình luận, dấu bút sáp, báo tin. Cần npm run local và bản build đang chạy với .env.local.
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
async function photo(date) {
  n++
  const buffer = await sharp(`public/samples/${String(n % 9 + 1).padStart(2, '0')}-hi.webp`).composite([{ input: randomBytes(48), raw: { width: 4, height: 4, channels: 3 }, left: 0, top: 0 }]).withExif({ IFD2: { DateTimeOriginal: date } }).jpeg({ quality: 85 }).toBuffer()
  return { name: `IMG_${5000 + n}.jpg`, mimeType: 'image/jpeg', buffer }
}
async function add(p, dates) { await p.locator('input[type=file]').first().setInputFiles(await Promise.all(dates.map(photo))); await btn(p, 'Xem ngay').waitFor({ timeout: 90e3 }) }
const until = async (f, ms = 8000) => { const end = Date.now() + ms; for (;;) { const v = await f(); if (v || Date.now() > end) return v; await new Promise(r => setTimeout(r, 150)) } }
const settle = p => p.waitForTimeout(700)

const an = await person({ ...D, serviceWorkers: 'block' }), password = 'mot-cau-dai-de-nho'
const anMail = mail(); await api(an, '/api/auth/signup', { method: 'POST', data: { email: anMail, password, name: 'An' } })
await an.goto(`${U}/chuyen-di`, { waitUntil: 'networkidle' }); ok('chưa có ảnh thì có lời hướng dẫn', await an.getByText('Chưa có chuyến nào').isVisible())
const H = ['2025:03:12 09:00:00', '2025:03:12 10:00:00', '2025:03:13 08:00:00', '2025:03:13 11:00:00', '2025:03:14 07:30:00']
await add(an, [...H, '2025:07:10 09:00:00'])
const token = (await json(an, '/api/invite', { method: 'POST', data: {} })).token
const binh = await person(M); await api(binh, '/api/auth/signup', { method: 'POST', data: { email: mail(), password, name: 'Bình', invite: token } })

/* ---------- lưới bìa ---------- */
await an.goto(`${U}/chuyen-di`, { waitUntil: 'networkidle' })
const reels = await json(an, '/api/reels'), hue = reels.find(r => r.total === 5), lone = reels.find(r => r.total === 1)
ok('gom thành một chuyến 3 ngày và một buổi lẻ', !!hue && !!lone && reels.length === 2, reels.map(r => r.total))
ok('chuyến đứng trên, buổi lẻ đứng dưới', await an.locator('section').nth(0).locator('li').count() === 1 && await an.locator('section').nth(1).locator('li').count() === 1)
await an.locator('section').nth(0).getByRole('button', { name: /^Đặt tên/ }).click(); await an.locator('#trip-name').fill('Đi Huế'); await btn(an, 'Lưu tên').click()
ok('đặt tên hiện ngay trên lưới', await until(() => an.getByText('Đi Huế', { exact: true }).isVisible()))
await settle(an); await shot(an, 'cd-luoi')
await an.getByRole('link', { name: /^Đi Huế/ }).click(); await an.waitForURL(`**/chuyen-di/${hue.id}`); await an.waitForLoadState('networkidle')

/* ---------- bên trong ---------- */
await until(async () => await an.locator('section:not(.picks, .sides, .echo) h2').count() === 3)
ok('chia đủ 3 ngày', (await an.locator('section:not(.picks, .sides, .echo) h2').allInnerTexts()).map(t => t.slice(0, 6)).join() === 'Ngày 1,Ngày 2,Ngày 3', await an.locator('section:not(.picks, .sides, .echo) h2').allInnerTexts())
ok('hiện đủ 5 ảnh', await until(async () => await an.locator('.tile').count() === 5)); await settle(an)
ok('ảnh tải được', await an.locator('.tile img, .cover img').evaluateAll(l => l.every(i => i.complete && i.naturalWidth > 0))); await shot(an, 'cd-mo')
const ids = await an.locator('.tile').evaluateAll(l => l.map(e => e.dataset.id))
await btn(an, 'Đổi ảnh bìa').click(); await an.locator(`.tile[data-id="${ids[3]}"]`).click()
ok('đổi được ảnh bìa', await until(async () => (await an.locator('.cover img').getAttribute('src')).includes(ids[3]))); ok('lưới cũng lấy bìa mới', (await json(an, '/api/reels')).find(r => r.id === hue.id).cover.includes(ids[3]))
ok('bìa ngoài chuyến bị từ chối', (await api(an, `/api/reels/${lone.id}`, { method: 'PATCH', data: { cover: ids[0] } })).status() === 404)
await settle(an)

/* ---------- dấu và bình luận ---------- */
await an.locator(`.tile[data-id="${ids[1]}"]`).click(); await an.locator('dialog.viewer[open]').waitFor(); await settle(an)
ok('lướt được hết cả chuyến', await until(async () => (await an.locator('.count').innerText()) === 'Tấm 2 trên 5'), await an.locator('.count').innerText())
await btn(an, 'Đáng nhớ').click(); ok('dấu lên ngay', await btn(an, 'Đáng nhớ').getAttribute('aria-pressed') === 'true'); ok('ghi tên người đánh dấu', (await an.locator('.drawn').innerText()) === 'An: Đáng nhớ')
await btn(an, 'Buồn cười').click(); ok('mỗi người một dấu', await until(async () => { const m = await json(an, `/api/memories/${ids[1]}`); return m.marks.length === 1 && m.marks[0].mark === 'laugh' }))
await an.getByRole('button', { name: /^Bình luận/ }).click(); await an.locator('dialog.talk[open]').waitFor(); await an.locator('#talk-text').fill('Chỗ này mưa to quá'); await an.keyboard.press('Enter')
ok('bình luận hiện ra', await until(() => an.locator('dialog.talk article').count())); await settle(an); await shot(an, 'cd-binh-luan')
ok('ảnh vẫn còn thấy bên cạnh', await an.evaluate(() => document.querySelector('dialog.talk').getBoundingClientRect().left > innerWidth / 2))
await an.keyboard.press('Escape'); ok('Esc chỉ đóng bình luận', await an.locator('dialog.viewer[open]').count() === 1 && await an.locator('dialog.talk[open]').count() === 0)
ok('nút đếm số bình luận', await btn(an, 'Bình luận, 1').isVisible()); await settle(an); await shot(an, 'cd-xem')
await btn(an, 'Về chuyến đi').click(); await an.locator('dialog.viewer[open]').waitFor({ state: 'detached' }).catch(() => {}); await settle(an)
ok('khung nhỏ có dấu và số lời', (await an.locator(`.tile[data-id="${ids[1]}"]`).getAttribute('aria-label')).includes('dấu buồn cười, 1 bình luận'), await an.locator(`.tile[data-id="${ids[1]}"]`).getAttribute('aria-label'))

/* ---------- người kia thấy ---------- */
await binh.context().clearCookies({ name: /^news-/ }); await binh.goto(U); await binh.waitForTimeout(800)
await api(an, `/api/memories/${ids[4]}/comments`, { method: 'POST', data: { text: 'Bánh khoái ngon nhất' } }); await api(an, `/api/memories/${ids[4]}/mark`, { method: 'PUT', data: { mark: 'love' } })
const asked = binh.waitForResponse(r => r.url().endsWith('/api/news')); await binh.goto(U); await asked; await settle(binh)
const said = await binh.locator('aside.news').innerText().catch(() => 'không có'); ok('thẻ báo bình luận và dấu', said.includes('An vừa bình luận 1 câu và đánh dấu 1 tấm'), said); await shot(binh, 'cd-tin')
await btn(binh, 'Xem').tap(); await binh.locator('dialog[open] .notes li').first().waitFor(); await settle(binh); await shot(binh, 'cd-tin-mo')
await binh.locator('dialog[open] .notes button').first().tap(); await binh.locator('dialog.viewer[open]').waitFor(); await settle(binh); await settle(binh)
ok('bấm vào là mở đúng tấm', await until(async () => (await binh.locator('.count').innerText()) === 'Tấm 5 trên 5'), await binh.locator('.count').innerText()); await shot(binh, 'cd-xem-dt')
ok('nút từ 44px', await binh.locator('dialog.viewer .react button').evaluateAll(l => l.every(b => b.offsetHeight >= 44 && b.offsetWidth >= 44)))
await binh.getByRole('button', { name: /^Bình luận/ }).tap(); await binh.locator('dialog.talk article').waitFor()
ok('không xóa được lời người khác', await binh.locator('dialog.talk article button').count() === 0)
await binh.locator('#talk-text').fill('Đi ăn lại nhé'); await btn(binh, 'Gửi').tap(); ok('trả lời được', await until(async () => await binh.locator('dialog.talk article').count() === 2)); await settle(binh); await shot(binh, 'cd-tra-loi')
await btn(binh, 'Xóa').tap(); await btn(binh, 'Bấm lần nữa để xóa').tap(); ok('xóa được lời của mình', await until(async () => await binh.locator('dialog.talk article').count() === 1))
const mine = (await json(an, `/api/memories/${ids[4]}/comments`))[0]; ok('API cũng chặn xóa lời người khác', (await api(binh, `/api/comments/${mine.id}`, { method: 'DELETE' })).status() === 404 && (await json(an, `/api/memories/${ids[4]}/comments`)).length === 1)
await btn(binh, 'Đóng').last().tap(); await btn(binh, 'Về chuyến đi').tap(); await settle(binh)
for (const [w, path] of [[390, '/chuyen-di'], [360, '/chuyen-di'], [360, `/chuyen-di/${hue.id}`], [360, '/kho']]) {
  await binh.setViewportSize({ width: w, height: 780 }); await binh.goto(U + path, { waitUntil: 'networkidle' })
  ok(`không tràn ngang ${path.slice(0, 11)} ở ${w}px`, await binh.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.main-nav > *')].every(e => e.scrollWidth <= e.clientWidth + 1 && e.getBoundingClientRect().right <= innerWidth)))
  if (path !== '/kho') await shot(binh, `cd-dt-${w}-${path.length > 12 ? 'mo' : 'luoi'}`)
}

/* ---------- mạng chậm: bấm dồn, bỏ sang tấm khác, gửi hỏng ---------- */
/** Giữ các lượt gọi lại cho tới khi bài kiểm cho đi */
const hold = async (p, path, method) => { const l = []; await p.route(path, r => r.request().method() === method ? void l.push(r) : r.fallback()); return l }
/** Thả hết, lượt sau đi trước: tình huống xấu nhất của mạng thật */
const flush = async (l) => { for (let quiet = 0; quiet < 5;) { const r = l.pop(); if (r) { await r.continue(); quiet = 0 } else quiet++; await an.waitForTimeout(150) } }
const at = async (no) => { for (let i = 0; i < 8; i++) { const cur = Number((await an.locator('.count').innerText()).split(' ')[1]); if (cur === no) break; await an.keyboard.press(cur < no ? 'ArrowRight' : 'ArrowLeft'); await an.waitForTimeout(250) } await settle(an) }
const pressed = async () => (await an.locator('.react .mark[aria-pressed="true"]').evaluateAll(l => l.map(b => b.getAttribute('aria-label')))).join(), oops = () => an.locator('dialog.viewer .info [role=alert]').count(), marksOf = async id => (await json(an, `/api/memories/${id}`)).marks.filter(m => m.by === 0).map(m => m.mark).join()
const said2 = () => an.getByRole('button', { name: /^Bình luận/ }).first(), openTalk = async () => { await said2().click(); await an.locator('dialog.talk[open]').waitFor(); await settle(an) }, shutTalk = async () => { await an.keyboard.press('Escape'); await an.locator('dialog.talk[open]').waitFor({ state: 'detached' }).catch(() => {}) }
await an.goto(`${U}/chuyen-di/${hue.id}`, { waitUntil: 'networkidle' }); await an.locator(`.tile[data-id="${ids[2]}"]`).click(); await an.locator('dialog.viewer[open]').waitFor(); await until(async () => (await an.locator('.count').innerText()) === 'Tấm 3 trên 5'); await settle(an)
const puts = await hold(an, '**/api/memories/*/mark', 'PUT')
await btn(an, 'Đáng nhớ').click(); await btn(an, 'Đáng nhớ').click(); await flush(puts)
ok('đánh dấu rồi lau ngay: kho không còn dấu', await marksOf(ids[2]) === '' && await pressed() === '', [await marksOf(ids[2]), await pressed()])
for (const k of ['Thích lắm', 'Đáng nhớ', 'Buồn cười', 'Ôi trời']) await btn(an, k).click(); await flush(puts)
ok('bấm dồn thì dấu bấm sau cùng thắng', await marksOf(ids[2]) === 'wow' && await pressed() === 'Ôi trời', [await marksOf(ids[2]), await pressed()])
await btn(an, 'Thích lắm').click(); await until(() => puts.length); await at(4); await btn(an, 'Đáng nhớ').click(); await until(() => puts.length === 2)
await puts.shift().fulfill({ status: 500, json: {} }); await settle(an); ok('tấm trước gửi hỏng: tấm đang xem không báo lỗi, không đổi dấu', await oops() === 0 && await pressed() === 'Đáng nhớ', [await oops(), await pressed()])
await flush(puts); await at(3); ok('tấm trước trở về dấu kho đang giữ', await pressed() === 'Ôi trời' && await marksOf(ids[2]) === 'wow' && await marksOf(ids[3]) === 'star', [await pressed(), await marksOf(ids[2]), await marksOf(ids[3])])
await btn(an, 'Thích lắm').click(); await until(() => puts.length); await puts.shift().fulfill({ status: 500, json: {} }); ok('gửi hỏng ở tấm đang xem thì có báo', await until(oops) === 1 && await pressed() === 'Ôi trời')
// đóng lại, mở tấm của ngày khác khi lượt gửi còn treo: ô nhỏ của tấm cũ vẫn phải trở về
await btn(an, 'Thích lắm').click(); await until(() => puts.length); await btn(an, 'Về chuyến đi').click(); await an.locator('dialog.viewer[open]').waitFor({ state: 'detached' }).catch(() => {}); await settle(an)
const tag = id => an.locator(`.tile[data-id="${id}"]`).getAttribute('aria-label'), was = await tag(ids[2]); await puts.shift().fulfill({ status: 500, json: {} }); await settle(an); ok('đóng rồi mới hỏng thì ô nhỏ cũng trở về', was.includes('dấu thích lắm') && (await tag(ids[2])).includes('dấu ôi trời'), [was, await tag(ids[2])])
await an.unroute('**/api/memories/*/mark')

await an.locator(`.tile[data-id="${ids[2]}"]`).click(); await an.locator('dialog.viewer[open]').waitFor(); await until(async () => (await an.locator('.count').innerText()) === 'Tấm 3 trên 5'); await settle(an)
const posts = await hold(an, '**/api/memories/*/comments', 'POST'), box = an.locator('#talk-text'), lines = an.locator('dialog.talk article')
await openTalk(); await box.fill('Lời của tấm 3'); await btn(an, 'Gửi').click(); await until(() => posts.length); await shutTalk(); await at(4); await openTalk(); await box.fill('Nháp của tấm 4')
await flush(posts); ok('lời gửi chậm không xóa nháp, không chui vào tấm khác', await box.inputValue() === 'Nháp của tấm 4' && await lines.count() === 0, [await box.inputValue(), await lines.allInnerTexts()])
await shutTalk(); ok('tấm đang xem không bị đếm nhầm', await said2().innerText() === 'Bình luận', await said2().innerText()); await at(3); ok('tấm cũ đếm đúng lời vừa gửi', await until(async () => await said2().innerText() === 'Bình luận, 1'), await said2().innerText())
await openTalk(); ok('mở lại tấm cũ: có lời, ô viết trống', await until(async () => await lines.count() === 1) && await box.inputValue() === '', [await lines.count(), await box.inputValue()])
await box.fill('Lời gửi hỏng'); await btn(an, 'Gửi').click(); await until(() => posts.length); await shutTalk(); await at(4); await openTalk(); const kept = await box.inputValue()
await posts.shift().fulfill({ status: 500, json: {} }); await settle(an); ok('gửi hỏng không báo nhầm ở tấm khác', kept === 'Nháp của tấm 4' && await box.inputValue() === kept && await an.locator('dialog.talk [role=alert]').count() === 0, [kept, await box.inputValue()])
await shutTalk(); await at(3); await openTalk(); ok('lời gửi hỏng còn trong nháp của tấm cũ', await box.inputValue() === 'Lời gửi hỏng', await box.inputValue())
await btn(an, 'Gửi').click(); await until(() => posts.length); await shutTalk(); await openTalk(); await flush(posts); ok('đóng rồi mở lại chính tấm đó: lời vào danh sách một lần, ô viết trống', await until(async () => await lines.count() === 2) && await box.inputValue() === '', [await lines.allInnerTexts(), await box.inputValue()])
await an.unroute('**/api/memories/*/comments'); const drops = await hold(an, '**/api/comments/*', 'DELETE')
await btn(an, 'Xóa').last().click(); await btn(an, 'Bấm lần nữa để xóa').click(); await until(() => drops.length); await shutTalk(); await at(4); await openTalk(); await flush(drops); ok('xóa chậm không đụng tấm khác', await lines.count() === 0 && await box.inputValue() === 'Nháp của tấm 4')
await shutTalk(); await at(3); ok('tấm cũ đếm đúng sau khi xóa', await until(async () => await said2().innerText() === 'Bình luận, 1'), await said2().innerText()); await an.unroute('**/api/comments/*')
// danh sách chưa kịp về mà lượt xóa đã xong
await openTalk(); const gets = await hold(an, '**/api/memories/*/comments', 'GET'), drops2 = await hold(an, '**/api/comments/*', 'DELETE'); await btn(an, 'Xóa').click(); await btn(an, 'Bấm lần nữa để xóa').click(); await until(() => drops2.length); await shutTalk(); await said2().click(); await until(() => gets.length); await flush(drops2); await flush(gets)
ok('xóa xong lúc danh sách còn đang tải thì vẫn đúng', await until(async () => await an.getByText('Chưa ai nói gì về tấm này.').isVisible()) && await an.locator('dialog.talk [role=alert]').count() === 0, await an.locator('dialog.talk').innerText()); await shutTalk(); ok('số lời về không', await until(async () => await said2().innerText() === 'Bình luận'), await said2().innerText())
await an.unroute('**/api/memories/*/comments'); await an.unroute('**/api/comments/*')

/* ---------- chia sẻ cả chuyến ---------- */
const day2 = u => u.pathname === '/api/memories' && u.searchParams.get('ngay') === '2025-03-13'
await an.route(day2, r => r.fulfill({ status: 500, json: {} })); await an.goto(`${U}/chuyen-di/${hue.id}`, { waitUntil: 'networkidle' }); await btn(an, 'Chia sẻ').click(); await settle(an)
ok('một ngày chưa tải được thì không chia sẻ thiếu', await an.locator('dialog[open]').count() === 0 && await an.getByText('Chưa lấy đủ ảnh của chuyến').isVisible(), await an.locator('dialog[open]').allInnerTexts()); await shot(an, 'cd-chia-se-thieu')
await an.unroute(day2); await settle(an); await btn(an, 'Chia sẻ').click(); ok('mạng trở lại thì chia sẻ đủ 5 tấm', await until(() => an.getByText('Chia sẻ 5 tấm').isVisible())); await an.keyboard.press('Escape')

/* ---------- hàng rào ---------- */
if (process.env.SUPABASE_URL) {
  // gọi thẳng database bằng token của một phiên đã đăng xuất: token còn hạn nhưng phải hết tác dụng
  const open = more => createClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false }, ...more })
  const live = open(), { data: { session } } = await live.auth.signInWithPassword({ email: anMail, password }), old = open({ global: { headers: { Authorization: `Bearer ${session.access_token}` } } }), me = session.user.id
  const write = await old.from('comments').insert({ memory_id: ids[0], author: me, body: 'phiên còn sống' }).select('id').single(); ok('phiên còn sống thì ghi thẳng được', !write.error, write.error)
  await old.from('marks').insert({ memory_id: ids[0], author: me, mark: 'love' }); await live.auth.signOut({ scope: 'local' })
  const no = [await old.from('comments').insert({ memory_id: ids[0], author: me, body: 'x' }), await old.from('marks').insert({ memory_id: ids[4], author: me, mark: 'wow' })], none = [await old.from('comments').delete().eq('id', write.data.id).select('id'), await old.from('marks').update({ mark: 'wow' }).eq('author', me).select('memory_id'), await old.from('marks').delete().eq('author', me).select('memory_id')]
  await old.from('marks').update({ mark: 'wow' }).neq('mark', 'x'); await old.from('comments').delete(); await old.from('marks').delete()
  ok('phiên đã đăng xuất không viết, sửa, xóa được lời và dấu', no.every(r => r.error) && none.every(r => !r.data?.length) && await marksOf(ids[0]) === 'love' && (await json(an, `/api/memories/${ids[0]}/comments`)).length === 1, [no.map(r => r.error?.code), none.map(r => r.data)])
  await api(an, `/api/comments/${write.data.id}`, { method: 'DELETE' }); await api(an, `/api/memories/${ids[0]}/mark`, { method: 'PUT', data: { mark: null } })
}
else console.log('BỎ QUA phần gọi thẳng database: thiếu SUPABASE_URL')
const la = await person(D); await api(la, '/api/auth/signup', { method: 'POST', data: { email: mail(), password, name: 'Lạ' } })
const tries = await Promise.all([api(la, `/api/reels/${hue.id}/trip`), api(la, `/api/memories/${ids[1]}/comments`), api(la, `/api/memories/${ids[1]}/comments`, { method: 'POST', data: { text: 'x' } }), api(la, `/api/memories/${ids[1]}/mark`, { method: 'PUT', data: { mark: 'love' } }), api(la, `/api/comments/${mine.id}`, { method: 'DELETE' })])
ok('kho khác không đọc, viết, xóa được', tries.every(r => r.status() === 404), tries.map(r => r.status()))
ok('dấu lạ và lời trống bị từ chối', (await api(an, `/api/memories/${ids[1]}/mark`, { method: 'PUT', data: { mark: 'tim' } })).status() === 422 && (await api(an, `/api/memories/${ids[1]}/comments`, { method: 'POST', data: { text: '   ' } })).status() === 422)
const both = await Promise.all(['love', 'wow', 'star'].map(mark => api(an, `/api/memories/${ids[0]}/mark`, { method: 'PUT', data: { mark } }))); ok('bấm dồn không hỏng', both.every(r => r.ok()) && (await json(an, `/api/memories/${ids[0]}`)).marks.length === 1, both.map(r => r.status()))

/* tấm chờ tráng: cất ảnh có bình luận vào cuộn chờ thì người kia không đọc được */
await api(an, `/api/memories/${ids[3]}/comments`, { method: 'POST', data: { text: 'bí mật' } })
await api(an, `/api/memories/${ids[3]}`, { method: 'PATCH', data: { deleted: true } })
ok('đang có dấu mà ảnh vào thùng rác thì đổi dấu báo không còn', await marksOf(ids[3]) === 'star' && (await api(an, `/api/memories/${ids[3]}/mark`, { method: 'PUT', data: { mark: 'wow' } })).status() === 404, (await api(an, `/api/memories/${ids[3]}/mark`, { method: 'PUT', data: { mark: 'wow' } })).status())
ok('ảnh vào thùng rác thì không viết thêm được', (await api(an, `/api/memories/${ids[3]}/comments`, { method: 'POST', data: { text: 'x' } })).status() === 404 && (await api(binh, `/api/memories/${ids[3]}/mark`, { method: 'PUT', data: { mark: 'love' } })).status() === 404)
const t = await json(an, `/api/reels/${hue.id}/trip`); ok('bìa bị xóa thì tự lấy tấm khác', t.reel.total === 4 && !t.reel.cover.includes(ids[3]) && t.reel.cover.startsWith('http'))
await api(an, `/api/memories/${ids[3]}`, { method: 'PATCH', data: { deleted: false } }); ok('khôi phục thì lời và bìa còn nguyên', (await json(an, `/api/memories/${ids[3]}/comments`)).length === 1 && (await json(an, `/api/reels/${hue.id}/trip`)).reel.cover.includes(ids[3]))
// gộp cả chuyến sang cuộn khác rồi hoàn tác: cuộn cũ bị xóa, được dựng lại cùng bìa
const moved = await json(an, '/api/memories/bulk', { method: 'POST', data: { do: 'move', reel: lone.id, ids } }); ok('chuyển hết ảnh thì chuyến cũ mất', (await api(an, `/api/reels/${hue.id}/trip`)).status() === 404)
await api(an, '/api/memories/bulk', { method: 'POST', data: { do: 'back', was: moved.was } }); const again = await json(an, `/api/reels/${hue.id}/trip`); ok('hoàn tác trả lại tên và bìa', again.reel?.title === 'Đi Huế' && again.reel.cover.includes(ids[3]), again)

const zip = (await (await api(an, '/api/export/2025')).body()).toString('utf8'); ok('tệp tải về có bình luận và dấu', zip.includes('Bánh khoái ngon nhất') && zip.includes('"dau": "Thích lắm"'))
await an.goto(`${U}/chuyen-di/${lone.id.replace(/^./, c => c === 'a' ? 'b' : 'a')}`); ok('chuyến không có thì nói rõ', await an.getByText('Chuyến này không còn nữa').isVisible())

/* ---------- xóa tấm cuối cùng thì bàn về trống, không kẹt ở "Đang bày lên bàn" ---------- */
await la.goto(U, { waitUntil: 'networkidle' }); await add(la, ['2025:05:05 09:00:00']); const slide = la.locator('.bench > .world:not(.ghost) .slide').first(); await slide.waitFor(); await settle(la); await settle(la)
const only = (await json(la, '/api/reels/view')).items[0].id, put = await slide.boundingBox(); await la.mouse.click(put.x + put.width / 2, put.y + put.height / 2); await la.locator('dialog.viewer[open]').waitFor(); await settle(la)
await btn(la, 'Việc khác').click(); await btn(la, 'Xóa tấm này').click(); await la.locator('.empty').waitFor(); await settle(la)
ok('xóa hết ảnh thì bàn mời thêm tấm mới', await until(() => la.getByText('Tấm đầu tiên của hai đứa').isVisible()), await la.locator('.empty').innerText()); await shot(la, 'cd-ban-trong')
await btn(la, 'Hoàn tác').click(); ok('hoàn tác thì bày lại', await until(async () => await la.locator('.world .slide').count() === 1))
await api(la, `/api/memories/${only}`, { method: 'PATCH', data: { deleted: true } }); await la.getByRole('link', { name: 'Kho phim' }).first().click(); await la.waitForURL('**/kho'); await settle(la); await la.getByRole('link', { name: 'Bàn sáng' }).first().click(); await la.locator('.empty').waitFor(); await settle(la)
ok('xóa ở nơi khác rồi quay về bàn cũng vậy', (await la.locator('.empty strong').innerText()) === 'Tấm đầu tiên của hai đứa', await la.locator('.empty strong').innerText())

console.log(bad ? `${bad} mục hỏng` : 'Tất cả đạt'); await browser.close(); process.exit(bad ? 1 : 0)
