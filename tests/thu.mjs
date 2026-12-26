// Thư hẹn ngày. Cần bản build đang chạy ở 4311. Chạy: node --env-file=.env.local tests/thu.mjs [thư mục ảnh chụp]
import { randomBytes } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { chromium } from 'playwright-core'

const U = process.env.URL ?? 'http://localhost:4311', OUT = process.argv[2], env = process.env
const browser = await chromium.launch({ channel: process.platform === 'win32' ? 'msedge' : 'chrome', args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] })
let bad = 0
const ok = (name, pass, extra = '') => { if (!pass) bad++; console.log(`${pass ? 'ĐẠT ' : 'HỎNG'} ${name} ${pass ? '' : JSON.stringify(extra)}`) }
const shot = (p, name) => OUT && p.screenshot({ path: `${OUT}/${name}.png`, fullPage: true })
const btn = (p, name) => p.getByRole('button', { name, exact: true })
const day = n => new Date(Date.now() + 7 * 3600e3 + n * 864e5).toISOString().slice(0, 10)
const password = 'mot-cau-dai-de-nho', mails = [0, 1].map(() => `t${randomBytes(6).toString('hex')}@example.com`)
const person = async (opts = {}) => {
  const c = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'light', ...opts }), p = await c.newPage()
  p.on('pageerror', e => ok('lỗi JS', false, e.message)); await p.addInitScript(() => { localStorage.setItem('intro', '1'); localStorage.setItem('soi', '1') })
  return p
}
const call = (p, method, path, data) => p.request.fetch(U + path, { method, data, headers: { origin: U } }).then(async r => ({ status: r.status(), data: await r.json().catch(() => null) }))
const p = await person(), q = await person({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }), x = await person()
await call(p, 'POST', '/api/auth/signup', { email: mails[0], password, name: 'An' })
const link = (await call(p, 'POST', '/api/invite')).data
await call(q, 'POST', '/api/auth/signup', { email: mails[1], password, name: 'Bình', invite: link.token ?? link.url?.split('/').pop() })
await call(x, 'POST', '/api/auth/signup', { email: `t${randomBytes(6).toString('hex')}@example.com`, password, name: 'Lạ' })
ok('hai người một kho', (await call(q, 'GET', '/api/me')).data.people?.length === 2, link)

await p.goto(`${U}/thu`); await p.waitForLoadState('networkidle'); await shot(p, 'thu-trong')
await btn(p, 'Niêm phong thư').click(); ok('thư trống thì nhắc', await p.getByText('Thư còn trống').isVisible())
const secret = 'Lúc mở lá này chắc tụi mình đã dọn nhà xong rồi.'
await p.getByLabel('Lời nhắn').fill(secret); await p.getByLabel('Mở vào ngày').fill(day(52)); await btn(p, 'Lưu nháp').click(); await p.getByText('Đã lưu nháp').waitFor()
await p.reload(); await p.waitForLoadState('networkidle'); ok('nháp còn sau khi mở lại', await p.getByLabel('Lời nhắn').inputValue() === secret && await p.getByLabel('Mở vào ngày').inputValue() === day(52))
ok('người ấy không thấy nháp', (await call(q, 'GET', '/api/letters')).data.draft === null)
const seal = async () => { await btn(p, 'Niêm phong thư').first().click(); await shot(p, 'thu-hoi'); await p.locator('dialog[open]').getByRole('button', { name: 'Niêm phong thư' }).click(); await p.getByText('Đã niêm phong tới').waitFor({ timeout: 15000 }); await p.waitForTimeout(1450); ok('kết thúc ở hộp đã dán băng, còn lời báo', await p.locator('dialog[open] .tin.shut').count() === 1 && await p.getByText('Đã niêm phong tới').isVisible()); await btn(p, 'Xong').click() }
await seal(); ok('niêm phong, nháp dọn đi', await p.locator('.can').count() === 1 && await p.getByLabel('Lời nhắn').inputValue() === '')

for (const [name, go, end] of [['Ghi âm', 'Bắt đầu ghi', 'Dừng ghi'], ['Quay video', 'Bắt đầu quay', 'Dừng quay']]) {
  await btn(p, name).click(); await btn(p, go).click(); await p.waitForTimeout(2600); if (name === 'Quay video') await shot(p, 'thu-quay')
  await btn(p, end).click(); await p.locator('.rec audio, .rec video.view:not(.mirror)').waitFor(); await p.getByLabel('Mở vào ngày').fill(day(100)); await seal()
}
ok('ghi âm và video vào kho', await p.locator('.can').count() === 3); await shot(p, 'thu')

const list = (await call(q, 'GET', '/api/letters')).data.items, ids = list.map(l => l.id)
ok('danh sách chỉ lộ người viết và ngày', list.every(l => Object.keys(l).sort().join() === 'by,days,id,opened,opensOn') && list[0].days === 52, list)
ok('chưa tới ngày thì cả hai không đọc được', (await Promise.all([p, q].flatMap(c => ids.map(id => call(c, 'GET', `/api/letters/${id}`))))).every(r => r.status === 404 && !JSON.stringify(r.data).includes(secret)))
const direct = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, { auth: { persistSession: false } }); await direct.auth.signInWithPassword({ email: mails[0], password })
ok('hỏi thẳng database cũng không ra', (await direct.from('letters').select('*')).data?.length === 0 && !!(await direct.from('letters').update({ opens_on: day(0) }).in('id', ids).select()).error)
ok('không nhận ngày đã qua, ngày sai, tệp lạ', (await Promise.all([{ kind: 'text', text: 'a', opensOn: day(0) }, { kind: 'text', text: 'a', opensOn: '2027-02-30' }, { kind: 'video', mime: 'text/html', bytes: 5, opensOn: day(3) }, { kind: 'audio', mime: 'video/mp4', bytes: 5, opensOn: day(3) }].map(d => call(p, 'POST', '/api/letters', d)))).every(r => r.status === 422))
const ghost = (await call(p, 'POST', '/api/letters', { kind: 'audio', mime: 'audio/mp4', bytes: 5, opensOn: day(3) })).data.id
ok('chưa có tệp thì không niêm phong được', (await call(p, 'POST', `/api/letters/${ghost}/seal`)).status === 409 && (await call(q, 'POST', `/api/letters/${ghost}/seal`)).status === 404 && (await call(q, 'GET', '/api/letters')).data.items.length === 3)

// Tua tới ngày mở
const admin = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } }); await admin.from('letters').update({ opens_on: day(0) }).in('id', ids)
ok('người ngoài không đọc được thư đã tới ngày', (await Promise.all(ids.map(id => call(x, 'GET', `/api/letters/${id}`)))).every(r => r.status === 404) && (await call(x, 'GET', '/api/letters')).data.items.length === 0)
const mine = async (c, id) => (await call(c, 'GET', '/api/letters')).data.items.find(l => l.id === id).opened
const due = async c => (await call(c, 'GET', '/api/me')).data.letters
ok('đếm đúng số thư chưa mở của từng người, người ngoài là 0', await due(p) === 3 && await due(q) === 3 && await due(x) === 0, [await due(p), await due(q), await due(x)])
// Người viết mở cả ba lá trước: người nhận vẫn còn nguyên
for (const id of ids) await call(p, 'GET', `/api/letters/${id}`)
ok('mỗi người có lần mở riêng', await mine(p, ids[0]) === true && await mine(q, ids[0]) === false)
ok('mở rồi thì không còn bị đếm', await due(p) === 0 && await due(q) === 3)
ok('không đọc thẳng được ai đã mở thư', !!(await direct.from('letter_views').select('*')).error)
await q.goto(U); await q.waitForLoadState('networkidle'); await shot(q, 'm-ban-thu'); const tab = q.locator('.main-nav a[href="/thu"]'); ok('điện thoại báo có thư tới ngày, đọc được bằng trình đọc màn hình', /Thư.*3 lá.*mở được/s.test(await tab.innerText()), await tab.innerText().catch(e => e.message))
await p.goto(U); await p.waitForLoadState('networkidle'); ok('đã mở hết thì không báo nữa', (await p.locator('.main-nav a[href="/thu"]').innerText()).trim() === 'Thư')
await q.goto(`${U}/thu`); await q.waitForLoadState('networkidle'); await shot(q, 'm-thu'); ok('người nhận vẫn thấy Mở được rồi', await q.getByRole('heading', { name: 'Mở được rồi' }).count() === 1 && await btn(q, 'Mở thư').count() === 3)
ok('không tràn ngang', await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
ok('nút từ 44px', await q.evaluate(() => [...document.querySelectorAll('button, a, input')].filter(e => e.offsetParent).every(e => e.getBoundingClientRect().height >= 43.5)))
await btn(q, 'Mở thư').first().tap(); ok('người nhận vẫn có cảnh gỡ băng', await q.locator('.letter.unseal .tin').waitFor({ timeout: 4000 }).then(() => true, () => false)); await q.getByText(secret).waitFor(); await q.waitForTimeout(300); await shot(q, 'm-thu-mo'); await btn(q, 'Đóng').tap()
await q.waitForTimeout(200); ok('đóng thư thì con trỏ bàn phím không bị lạc', await q.evaluate(() => document.activeElement !== document.body)); ok('đọc được, chuyển sang Đã mở', await q.locator('.read li').first().waitFor().then(() => true))
for (const tag of ['audio', 'video']) {
  await btn(q, 'Mở thư').first().tap(); const m = q.locator('dialog[open] audio, dialog[open] video'); await m.waitFor()
  ok(`thư ${tag} phát được`, await m.evaluate(async (e) => { e.muted = true; await e.play(); await new Promise(r => setTimeout(r, 700)); return e.currentTime > 0.2 }).catch(e => e.message) === true); await btn(q, 'Đóng').tap(); await q.waitForTimeout(400)
}
ok('mở hết thì lời báo tự mất, không cần tải lại', await due(q) === 0 && (await tab.innerText()).trim() === 'Thư', await tab.innerText())
await q.locator('.read button').first().tap(); await q.locator('dialog[open] .letter').waitFor(); ok('mở lại lần sau thì không gỡ băng nữa', await q.locator('.letter.unseal').count() === 0); await btn(q, 'Đóng').tap()
// Thư chưa tới ngày thì không hé lộ gì
await admin.from('letters').update({ opens_on: day(1) }).eq('id', ids[0]); await admin.from('letter_views').delete().eq('letter_id', ids[0]); ok('thư chưa tới ngày không bị đếm', await due(q) === 0)

/* Ngày quen nhau */
const since = d => new Date(Date.now() + 7 * 3600e3 - d * 864e5).toISOString().slice(0, 10), put = (c, v) => call(c, 'PUT', '/api/together', { since: v })
ok('chưa nhập thì không hiện gì', (await call(p, 'GET', '/api/me')).data.day === null)
ok('không nhận ngày mai, ngày sai', (await Promise.all([since(-1), '2025-02-30', '1800-01-01', 'x'].map(v => put(p, v)))).every(r => r.status === 422))
await put(p, since(0)); ok('ngày quen là ngày thứ 1', (await call(q, 'GET', '/api/me')).data.day === 1)
await p.goto(`${U}/settings`); await p.waitForLoadState('networkidle'); await p.getByLabel('Ngày hai đứa quen nhau').fill(since(1233)); await btn(p, 'Lưu ngày').click(); await p.getByText('Đã lưu').waitFor(); await shot(p, 'cai-dat')
await q.goto(U); await q.waitForLoadState('networkidle'); await shot(q, 'm-ban-ngay'); ok('người kia thấy số ngày trên Bàn sáng', await q.getByText('Ngày thứ 1.234 của An và Bình').isVisible()); ok('Bàn sáng không tràn ngang', await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
ok('kho khác không bị ảnh hưởng', (await call(x, 'GET', '/api/me')).data.day === null)
await q.goto(`${U}/settings`); await q.waitForLoadState('networkidle'); await btn(q, 'Bỏ ngày này').tap(); await q.getByText('Đã bỏ').waitFor(); ok('ai cũng bỏ được', (await call(p, 'GET', '/api/me')).data.day === null)
await browser.close(); console.log(bad ? `${bad} mục hỏng` : 'Tất cả đạt'); process.exitCode = bad ? 1 : 0
