// Quên, đặt lại, đổi mật khẩu, đăng xuất mọi thiết bị. Cần npm run local (có hộp thư giả) và bản build ở 4311.
// Chạy: node --env-file=.env.local tests/mat-khau.mjs [thư mục ảnh chụp]
import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { chromium } from 'playwright-core'

const env = process.env, U = env.URL ?? 'http://localhost:4311', OUT = process.argv[2], MAIL = env.MAIL_URL
if (!MAIL) { console.error('Thiếu MAIL_URL. Chạy npm run local:stop rồi npm run local để bật hộp thư giả.'); process.exit(2) }
let bad = 0
const ok = (n, p, x = '') => { if (!p) bad++; console.log(`${p ? 'ĐẠT ' : 'HỎNG'} ${n} ${p ? '' : JSON.stringify(x)}`) }
const mail = () => `t${randomBytes(6).toString('hex')}@example.com`, wait = ms => new Promise(r => setTimeout(r, ms)), first = 'mot-cau-dai-de-nho'
const sql = input => execFileSync('docker', ['exec', '-i', env.DB ?? 'supabase_db_the-memory', 'psql', '-U', 'supabase_admin', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-q', '-At'], { input, encoding: 'utf8' }).trim()
const browser = await chromium.launch({ channel: process.platform === 'win32' ? 'msedge' : 'chrome' })
const device = async (width = 390) => {
  const c = await browser.newContext({ viewport: { width, height: 800 }, isMobile: width < 700, hasTouch: true, colorScheme: 'light' }), p = await c.newPage()
  p.on('pageerror', e => ok('lỗi JS', false, e.message)); await p.addInitScript(() => { try { localStorage.setItem('intro', '1'); localStorage.setItem('soi', '1') } catch { /* about:blank */ } }); return p
}
const call = (p, method, path, data, headers = {}) => p.request.fetch(U + path, { method, data, headers: { origin: U, ...headers } }).then(async r => ({ status: r.status(), data: await r.json().catch(() => null), text: await r.text() }))
const login = (p, email, password) => call(p, 'POST', '/api/auth/login', { email, password })
const inbox = async email => (await (await fetch(`${MAIL}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`)).json()).messages
/** Đợi email thứ n rồi lấy link trong đó */
const linkOf = async (email, n = 1) => { for (let i = 0; i < 50; i++) { const l = await inbox(email); if (l.length >= n) { const m = await (await fetch(`${MAIL}/api/v1/message/${l[0].ID}`)).json(); return { m, url: /href="([^"]+)"/.exec(m.HTML)[1].replaceAll('&amp;', '&') } } await wait(200) } throw new Error('không thấy email') }
const here = url => U + new URL(url).pathname + new URL(url).hash
const tokenIn = async p => { const jar = await p.context().cookies(), raw = jar.filter(c => /auth-token([.][0-9]+)?$/.test(c.name)).sort((a, b) => a.name.localeCompare(b.name)).map(c => c.value).join(''); return JSON.parse(Buffer.from(decodeURIComponent(raw).replace('base64-', ''), 'base64url')).access_token }
/** Gọi thẳng database bằng token, không qua máy chủ web */
const direct = token => createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, { auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${token}` } } })
const sees = async (token) => { const d = direct(token), n = async t => (await d.from(t).select('*')).data?.length ?? 0; return { members: await n('members'), notes: await n('notes'), drafts: await n('letter_drafts'), couples: await n('couples'), shares: await n('shares'), waiting: (await d.rpc('letters_waiting')).data ?? 0, rolls: (await d.rpc('my_rolls')).data?.length ?? 0, invite: !(await d.rpc('create_invite')).error } }

/* Hai người, An có hai máy */
const E = mail(), EB = mail(), a = await device(), a2 = await device(), b = await device()
await call(a, 'POST', '/api/auth/signup', { email: E, password: first, name: 'An' }); await call(b, 'POST', '/api/auth/signup', { email: EB, password: first, name: 'Bình', invite: (await call(a, 'POST', '/api/invite', {})).data.token })
await login(a2, E, first); await call(a, 'PUT', '/api/letters/draft', { text: 'Đang viết dở', opensOn: null })
const day = n => new Date(Date.now() + 7 * 3600e3 + n * 864e5).toISOString().slice(0, 10), letter = (await call(b, 'POST', '/api/letters', { kind: 'text', text: 'BIMATCHUATOINGAY', opensOn: day(9) })).data.id
const me0 = (await call(a, 'GET', '/api/me')).data, uid = sql(`select id from auth.users where email = '${E}'`), old = await tokenIn(a2), oldA = await tokenIn(a)
const live = await sees(old); ok('phiên đang sống gọi thẳng database được', live.members === 2 && live.drafts === 1 && live.couples === 1, live)

/* Xin link: không lộ email nào có tài khoản */
await a.goto(`${U}/login`); const p = await device()
await p.goto(`${U}/login`); await p.waitForLoadState('networkidle'); await p.getByLabel('Email').fill(` ${E}`.trim()); await p.getByRole('link', { name: 'Quên mật khẩu' }).tap(); await p.waitForURL('**/quen-mat-khau')
ok('email đã gõ được mang sang', await p.getByLabel('Email').inputValue() === E); if (OUT) await p.screenshot({ path: `${OUT}/quen.png` })
await p.getByRole('button', { name: 'Gửi link cho tôi' }).tap(); await p.getByText('một link đang trên đường tới').waitFor(); if (OUT) await p.screenshot({ path: `${OUT}/quen-xong.png` })
const { m, url } = await linkOf(E)
ok('email tiếng Việt, link dựng từ cấu hình', m.Subject === 'Đặt lại mật khẩu Bàn soi phim' && /^http:\/\/localhost:4300\/+mat-khau-moi#ma=\w+$/.test(url) && m.Text.includes('Nếu không phải bạn'), url)
const ghost = mail(), g = await call(p, 'POST', '/api/auth/forgot', { email: ghost }), r = await call(p, 'POST', '/api/auth/forgot', { email: EB.toUpperCase() })
ok('email không có tài khoản nhận câu trả lời y hệt', g.status === r.status && g.text === r.text && g.status === 200, [g, r])
ok('Host giả không đổi được link', (await call(p, 'POST', '/api/auth/forgot', { email: EB }, { 'x-forwarded-host': 'ke-gian.example', origin: 'http://ke-gian.example' })).status === 200 && (await wait(1500), (await linkOf(EB)).url.startsWith('http://localhost:4300/')))
const admin = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } }), speed = { co: [], khong: [] }
for (let i = 0; i < 5; i++) for (const k of i % 2 ? ['co', 'khong'] : ['khong', 'co']) { const e = mail(); if (k === 'co') await admin.auth.admin.createUser({ email: e, password: first, email_confirm: true }); const t = performance.now(); await call(p, 'POST', '/api/auth/forgot', { email: e }); speed[k].push(Math.round(performance.now() - t)); await wait(300) }
const mid = l => [...l].sort((x, y) => x - y)[2]; ok('thời gian trả lời không cho biết email có tài khoản', Math.abs(mid(speed.co) - mid(speed.khong)) < 25, speed); console.log('     ms:', JSON.stringify(speed))
await call(p, 'POST', '/api/auth/forgot', { email: EB }); for (let i = 0; i < 2; i++) await call(p, 'POST', '/api/auth/forgot', { email: ghost })
const lim = [await call(p, 'POST', '/api/auth/forgot', { email: EB }), await call(p, 'POST', '/api/auth/forgot', { email: ghost })]; ok('xin quá ba lần thì cả hai loại email cùng bị chặn như nhau', lim[0].status === 429 && lim[0].text === lim[1].text, lim)
ok('email không tồn tại thì không có thư nào', !(await inbox(ghost)).length)
const spin = []; for (let i = 0; i < 25; i++) spin.push((await call(p, 'POST', '/api/auth/forgot', { email: `x${i}@example.com` }, { 'x-forwarded-for': `9.9.9.${i}` })).status); ok('tự điền X-Forwarded-For không qua được giới hạn', spin.at(-1) === 429, spin)

/* Mở link nhiều lần không mất mã; máy đang đăng nhập người khác vẫn dùng được */
const asked = []; p.on('request', q => { asked.push(q.url() + (q.headers().referer ?? '')) }); b.on('request', q => { asked.push(q.url() + (q.headers().referer ?? '')) })
for (const q of [p, p, b]) { await q.goto('about:blank'); await q.goto(here(url)); await q.getByRole('button', { name: 'Đặt mật khẩu mới' }).waitFor(); await q.waitForLoadState('networkidle') }
const code = new URL(url).hash.slice(4); ok('mã không gửi lên máy chủ, không nằm lại trên thanh địa chỉ', !asked.some(x => x.includes(code)) && !b.url().includes(code) && !p.url().includes('#'), b.url())
await p.reload(); await p.getByText('quay lại email và bấm link lần nữa').waitFor(); ok('tải lại trang thì nói rõ phải mở lại từ email', true)
await p.goto('about:blank'); await p.goto(`${U}//mat-khau-moi#ma=${code}`); await p.getByRole('button', { name: 'Đặt mật khẩu mới' }).waitFor(); await p.waitForLoadState('networkidle'); ok('địa chỉ web thừa dấu / thì link vẫn chạy', p.url() === `${U}/mat-khau-moi` && await p.getByRole('button', { name: 'Đặt mật khẩu mới' }).isEnabled(), p.url())
const reset = (token, password) => call(p, 'POST', '/api/auth/reset', { token, password })
ok('mật khẩu sai quy tắc bị chặn trước khi dùng mã', (await reset(code, 'ngan')).status === 422 && (await reset(code, 'ế'.repeat(40))).data.data.code === 'long_password')
ok('origin lạ bị chặn', (await call(p, 'POST', '/api/auth/reset', { token: code, password: 'x'.repeat(9) }, { origin: 'https://ke-gian.example' })).status === 403)

/* Supabase hỏng đúng lúc đổi: người dùng thử lại được dù mã trong email đã bị dùng */
sql(`create function public.tam_hong() returns trigger language plpgsql as $$ begin raise exception 'tam hong'; end $$; create trigger tam_hong before update of encrypted_password on auth.users for each row when (old.id = '${uid}' and old.encrypted_password is distinct from new.encrypted_password) execute function public.tam_hong();`)
const second = 'cau-moi-sau-khi-quen'
await b.getByLabel('Mật khẩu mới').fill(second)
try { await b.getByRole('button', { name: 'Đặt mật khẩu mới' }).tap(); await b.getByRole('alert').waitFor(); ok('đổi hỏng thì nói rõ', (await b.getByRole('alert').textContent()).includes('Chưa đổi được mật khẩu'), await b.getByRole('alert').textContent()) }
finally { sql('drop trigger if exists tam_hong on auth.users; drop function if exists public.tam_hong();') }
if (OUT) await b.screenshot({ path: `${OUT}/moi-hong.png` })
ok('lúc hỏng thì mật khẩu cũ vẫn dùng được', (await login(await device(), E, first)).status === 200)
await b.getByRole('button', { name: 'Đặt mật khẩu mới' }).tap(); await b.waitForURL('**/login'); await b.getByText('Đã đặt mật khẩu mới').waitFor(); await b.waitForLoadState('networkidle'); ok('thử lại thì đặt được, máy đang đăng nhập người khác về trang đăng nhập', b.url() === `${U}/login` && (await call(b, 'GET', '/api/me')).data.signedIn === false); if (OUT) await b.screenshot({ path: `${OUT}/dang-nhap-lai.png` })

/* Sau khi đặt lại */
ok('phiên cũ ở cả hai máy bị chặn', (await call(a, 'GET', '/api/me')).data.signedIn === false && (await call(a2, 'GET', '/api/memories')).status === 401)
const dead = await sees(old), nuke = await direct(old).rpc('create_couple', { my_name: 'x' }); ok('token cũ gọi thẳng database không thấy gì, không làm được gì', !Object.values(dead).some(Boolean) && nuke.error?.message === 'no_session', [dead, nuke.error])
await direct(old).from('letter_drafts').update({ body: 'bị sửa' }).eq('author', uid); ok('token cũ không sửa được thư nháp', sql(`select body from public.letter_drafts where author = '${uid}'`) === 'Đang viết dở')
ok('mật khẩu cũ bị từ chối, link dùng lại bị từ chối', (await login(a, E, first)).status === 401 && (await reset(code, 'mot-cau-khac-nua')).data.data.code === 'bad_link')
await b.goto(`${U}/login`); await b.waitForLoadState('networkidle'); await b.getByLabel('Email').fill(E); await b.getByLabel('Mật khẩu').fill(second); await b.getByRole('button', { name: 'Đăng nhập' }).tap(); await b.waitForURL(`${U}/`)
const me1 = (await call(b, 'GET', '/api/me')).data; ok('đăng nhập bằng mật khẩu mới, kho và thư nháp còn nguyên', me1.email === E && JSON.stringify(me1.people) === JSON.stringify(me0.people) && me1.slot === me0.slot && sql(`select id from auth.users where email = '${E}'`) === uid && (await call(b, 'GET', '/api/letters')).text.includes('Đang viết dở'), me1)
ok('thư chưa tới ngày vẫn khóa', (await call(b, 'GET', `/api/letters/${letter}`)).status === 404)

/* Đổi mật khẩu trong Cài đặt */
await login(a, E, second); await login(a2, E, second); const tok2 = await tokenIn(a2), third = 'cau-thu-ba-cho-chac'
await a.goto(`${U}/settings`); await a.waitForLoadState('networkidle'); await a.getByRole('button', { name: 'Đổi mật khẩu' }).tap(); await a.getByLabel('Mật khẩu hiện tại').fill('sai-mat-khau'); await a.getByLabel('Mật khẩu mới').fill(third); const go = a.getByRole('button', { name: 'Lưu mật khẩu mới' }); await go.tap(); await a.getByText('Mật khẩu hiện tại chưa đúng').waitFor()
ok('sai mật khẩu hiện tại thì không đổi, không bị đăng xuất', (await call(a, 'GET', '/api/me')).data.signedIn && (await call(a2, 'GET', '/api/me')).data.signedIn)
await a.getByLabel('Mật khẩu hiện tại').fill(second); await go.tap(); await a.getByText('Đã đổi mật khẩu').waitFor(); await a.getByText('Đã đổi mật khẩu').scrollIntoViewIfNeeded(); if (OUT) await a.screenshot({ path: `${OUT}/cai-dat.png` })
ok('đổi xong: máy này ở lại, máy kia bị chặn', (await call(a, 'GET', '/api/me')).data.signedIn && (await call(a2, 'GET', '/api/memories')).status === 401 && !(await sees(tok2)).members)
{ // máy đã bị cắt bấm Đăng xuất mọi thiết bị thì không được báo là xong
  const r = await call(a2, 'POST', '/api/auth/logout-all', {}); ok('máy đã bị cắt không báo xong khi chưa cắt được máy nào', r.status === 401 && (await call(a, 'GET', '/api/me')).data.signedIn === true, r)
}
ok('chỉ còn đúng một phiên', sql(`select count(*) from auth.sessions where user_id = '${uid}'`) === '1')
const tries = []; for (let i = 0; i < 5; i++) tries.push((await call(a, 'POST', '/api/auth/password', { current: `doan-${i}`, password: 'mot-cau-khac-nua' })).status); ok('đoán mật khẩu hiện tại nhiều lần thì bị chặn', tries.at(-1) === 429, tries)

/* Đổi được mà chưa cắt được phiên: nói rõ, không cho bấm lại bằng mã đã dùng */
await p.route('**/api/auth/reset', q => q.fulfill({ status: 502, json: { data: { code: 'half_done' } } })); await p.goto('about:blank'); await p.goto(`${U}/mat-khau-moi#ma=${'a'.repeat(56)}`); await p.waitForLoadState('networkidle'); await p.getByLabel('Mật khẩu mới').fill(third); await p.getByRole('button', { name: 'Đặt mật khẩu mới' }).tap(); await p.getByText('Mật khẩu đã đổi, nhưng').waitFor()
ok('đổi được nhưng chưa cắt được phiên: chỉ còn lối đăng nhập', await p.getByRole('button', { name: 'Đặt mật khẩu mới' }).count() === 0 && await p.getByRole('link', { name: 'Về trang đăng nhập' }).count() === 1)

/* Đăng xuất mọi thiết bị */
await login(a2, E, third); const tok3 = await tokenIn(a2)
await a.evaluate(async () => { await (await caches.open('recent')).put('/recent/x.webp', new Response('x')) })
await a.getByRole('button', { name: 'Đăng xuất mọi thiết bị' }).tap(); await a.getByRole('dialog').waitFor(); await wait(400); if (OUT) await a.screenshot({ path: `${OUT}/hoi.png` })
await a.getByRole('dialog').getByRole('button', { name: 'Đăng xuất mọi thiết bị' }).tap(); await a.waitForURL('**/login')
ok('mọi máy bị đăng xuất, máy này dọn ảnh cất sẵn', (await call(a, 'GET', '/api/me')).data.signedIn === false && (await call(a2, 'GET', '/api/memories')).status === 401 && !(await sees(tok3)).members && !await a.evaluate(() => caches.has('recent')) && sql(`select count(*) from auth.sessions where user_id = '${uid}'`) === '0')
ok('Bình không bị ảnh hưởng mật khẩu', (await login(b, EB, first)).status === 200)
ok('token cũ nhất vẫn chết', !(await sees(oldA)).members)
for (const path of ['/quen-mat-khau', '/mat-khau-moi#ma=' + 'a'.repeat(56), '/settings']) for (const w of [390, 360]) { await b.setViewportSize({ width: w, height: 800 }); await b.goto('about:blank'); await b.goto(U + path); await b.waitForLoadState('networkidle'); ok(`không tràn ngang: ${path.slice(0, 14)} ${w}px`, await b.evaluate(() => document.documentElement.scrollWidth <= innerWidth)) }
await browser.close(); console.log(bad ? `${bad} mục hỏng` : 'Tất cả đạt'); process.exitCode = bad ? 1 : 0
