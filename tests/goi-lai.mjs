// Những tấm không gợi lại: ẩn từng tấm, tấm đang chọn, trọn cuộn dài; xem lại và bật lại. Cần bản build đang chạy và Supabase trên máy.
// Chạy: node --env-file=.env.local tests/goi-lai.mjs [thư mục ảnh chụp]
import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'
import { chromium } from 'playwright-core'

const U = process.env.URL ?? 'http://localhost:4311', OUT = process.argv[2], env = process.env, N = 620
let bad = 0
const ok = (n, p, x = '') => { if (!p) bad++; console.log(`${p ? 'ĐẠT ' : 'HỎNG'} ${n} ${p ? '' : JSON.stringify(x)}`) }
const browser = await chromium.launch({ channel: process.platform === 'win32' ? 'msedge' : 'chrome' })
const pics = [2, 3, 5].map(i => readFileSync(`public/samples/0${i}-sm.webp`)), phone = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }
const person = async (opts = {}) => {
  const c = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'light', ...opts })
  await c.route(u => u.href.startsWith(env.S3_ENDPOINT), r => r.fulfill({ body: pics[r.request().url().charCodeAt(70) % 3], contentType: 'image/webp', headers: { 'access-control-allow-origin': '*' } })) // dữ liệu giả, không có tệp thật
  const p = await c.newPage(); p.on('pageerror', e => ok('lỗi JS', false, e.message)); p.on('console', m => /hydrat/i.test(m.text()) && ok('hydration', false, m.text()))
  await p.addInitScript(() => { localStorage.setItem('intro', '1'); localStorage.setItem('soi', '1') }); return p
}
const p = await person(), q = await person(phone), x = await person(), password = 'mot-cau-dai-de-nho', mail = () => `t${randomBytes(6).toString('hex')}@example.com`, email = mail()
const call = (c, method, path, data) => c.request.fetch(U + path, { method, data, headers: { origin: U } }).then(async r => ({ status: r.status(), data: await r.json().catch(() => null) }))
const btn = (c, name) => c.getByRole('button', { name, exact: true }), shot = (c, name) => OUT && c.screenshot({ path: `${OUT}/${name}.png` })
await call(p, 'POST', '/api/auth/signup', { email, password, name: 'An' }); const invite = (await call(p, 'POST', '/api/invite', {})).data.token
await call(q, 'POST', '/api/auth/signup', { email: mail(), password, name: 'Bình', invite }); await call(x, 'POST', '/api/auth/signup', { email: mail(), password, name: 'Lạ' })
const db = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } }), direct = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, { auth: { persistSession: false } })
const uid = (await direct.auth.signInWithPassword({ email, password })).data.user.id
const couple = (await db.from('members').select('couple_id').eq('user_id', uid).single()).data.couple_id
const sql = input => execFileSync('docker', ['exec', '-i', env.DB ?? 'supabase_db_the-memory', 'psql', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1', '-q', '-t', '-A'], { input, encoding: 'utf8' }).trim()
const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date())
// Cuộn dài chụp đúng hôm nay ba năm trước: N tấm, thêm 4 tấm chờ tráng và 1 tấm trong thùng rác. Cuộn nhỏ mới chụp gần đây.
const [reel, near] = sql(`do $$ declare r uuid := gen_random_uuid(); s uuid := gen_random_uuid(); w uuid := gen_random_uuid(); begin
  insert into public.reels (id, couple_id, title) values (r, '${couple}', 'Huế năm ấy'), (s, '${couple}', 'Tuần rồi');
  insert into public.rolls (id, couple_id, author, opens_at) values (w, '${couple}', '${uid}', now() + interval '9 hours');
  create temp table m as select gen_random_uuid() as id, g from generate_series(1, ${N + 5 + 3}) g;
  insert into public.memories (id, couple_id, uploaded_by, status, file_name, mime, bytes, client_key, sha256, width, height, blur, taken_at, place, waiting, roll_id, deleted_at)
    select id, '${couple}', '${uid}', 'ready', 'a.jpg', 'image/jpeg', 1000, 'goi-lai', md5(id::text), 640, 427, 'data:,',
      case when g > ${N + 5} then '${today}'::date - 5 + time '09:00' else '${today}'::date - interval '3 years' + interval '6 hours' + g * interval '1 minute' end, 'Huế',
      g between ${N + 1} and ${N + 4}, case when g between ${N + 1} and ${N + 4} then w end, case when g = ${N + 5} then now() end from m;
  insert into public.reel_items select case when g > ${N + 5} then s else r end, id from m; end $$; select id from public.reels where couple_id = '${couple}' order by title;`).split('\n')
const hidden = async (c, extra = '') => (await call(c, 'GET', `/api/memories?hidden=1${extra}`)).data, bulk = (c, ids, recall) => call(c, 'POST', '/api/memories/bulk', { do: 'recall', ids, recall }), roll = (c, id, recall) => call(c, 'POST', `/api/reels/${id}/recall`, { recall })
const recall = async (c = p) => (await call(c, 'GET', `/api/recall?today=${today}`)).data, suggest = async () => (await call(p, 'GET', `/api/reels/view?today=${today}`)).data
const total = async () => (await call(p, 'GET', '/api/memories')).data.total

try {
  const start = await recall(), all0 = await total(); ok('ban đầu có tấm được gợi, chưa ẩn tấm nào', start?.years === 3 && (await suggest()).reason === 'this_day' && (await hidden(p)).total === 0)

  /* Từng tấm */
  const one = start.memory.id; await call(q, 'PATCH', `/api/memories/${one}`, { recall: false })
  const l1 = await hidden(p); ok('một người ẩn thì cả hai thấy trong danh sách, không nói ai ẩn', l1.total === 1 && l1.items[0].id === one && !/hidden_by|who|recall/.test(Object.keys(l1.items[0]).join()), Object.keys(l1.items[0] ?? {}))
  ok('tấm đã ẩn không được gợi, tấm khác vẫn được', (await recall())?.memory.id !== one && !!(await recall()))

  /* Trọn cuộn hơn 500 tấm */
  const h = await roll(p, reel, false)
  ok(`ẩn trọn cuộn ${N} tấm một lần, báo 4 tấm chờ tráng bị bỏ qua`, h.data.count === N - 1 && h.data.waiting === 4 && !h.data.ids.includes(one), [h.data.count, h.data.waiting])
  ok('không gợi lại nữa, cuộn cũng không được chọn vì ngày này', await recall() === null && await recall(q) === null && (await suggest()).reason !== 'this_day', (await suggest()).reason)
  ok('tấm chờ tráng không bị ẩn, tấm trong thùng rác thì ẩn theo', sql(`select count(*) filter (where waiting and recall), count(*) filter (where deleted_at is not null and not recall) from public.memories where couple_id = '${couple}'`) === '4|1')
  ok('ẩn không làm mất ảnh, cuộn vẫn bày được', await total() === all0 && (await call(p, 'GET', `/api/reels/view?id=${reel}`)).data.reel.total === N)
  const a = await hidden(q, '&size=100'), b = await hidden(q, '&size=100&from=600'), over = await hidden(q, '&size=100&from=5000'); ok('danh sách có phân trang, không kèm thùng rác và tấm chờ', a.total === N && a.items.length === 100 && b.items.length === N - 600 && !b.items.some(m => a.items.some(v => v.id === m.id)) && over.items.length === 0, [a.total, a.items.length, b.items.length])
  ok('ẩn lần nữa thì không đổi gì', (await roll(p, reel, false)).data.ids.length === 0)
  for (let i = 0; i < h.data.ids.length; i += 500) await bulk(p, h.data.ids.slice(i, i + 500), true)
  const l2 = await hidden(p); ok('hoàn tác không bật nhầm tấm đã ẩn từ trước', l2.total === 1 && l2.items[0].id === one, l2.total)
  const waits = sql(`select id from public.memories where couple_id = '${couple}' and waiting limit 1`)
  const w = await bulk(p, [waits], false); ok('chọn trúng tấm chờ tráng thì bỏ qua và báo', w.data.count === 0 && w.data.waiting === 1, w.data)
  const fresh = randomBytes(4).toString('hex'); sql(`with n as (insert into public.memories (couple_id, uploaded_by, status, file_name, bytes, client_key, sha256, width, height, blur, taken_at) values ('${couple}', '${uid}', 'ready', 'b.jpg', 1000, 'goi-lai', '${fresh}', 640, 427, 'data:,', '${today}'::date - interval '3 years' + interval '20 hours') returning id) insert into public.reel_items select '${reel}', id from n;`)

  /* Người ngoài */
  const o = await roll(x, reel, false), ob = await bulk(x, [one], true); ok('người ngoài kho không ẩn, không bật, không xem được', o.status === 404 && ob.data.count === 0 && ob.data.waiting === 0 && (await hidden(x)).total === 0 && (await bulk(x, [waits], false)).data.waiting === 0 && (await hidden(p)).total === 1, [o.status, ob.data])
  ok('chưa đăng nhập thì bị chặn', (await fetch(`${U}/api/memories?hidden=1`)).status === 401 && (await fetch(`${U}/api/reels/${reel}/recall`, { method: 'POST', headers: { 'content-type': 'application/json', 'origin': U }, body: '{"recall":false}' })).status === 401)
  ok('gửi sai thì từ chối', (await call(p, 'POST', `/api/reels/${reel}/recall`, {})).status === 422 && (await bulk(p, Array(501).fill(one), false)).status === 422)

  /* Giao diện: ẩn cả cuộn từ lời gợi, trên điện thoại */
  await q.goto(U); await btn(q, 'Xem lại tấm này').tap(); await q.waitForTimeout(500); await btn(q, 'Không muốn được gợi lại').tap(); await shot(q, 'm-goi'); await btn(q, 'Đừng gợi lại cả cuộn').tap()
  await q.getByText(`Sẽ không gợi lại ${N} tấm cho cả hai người. Bỏ qua 4 tấm chờ tráng`).waitFor({ timeout: 8000 }); await shot(q, 'm-goi-xong'); ok('ẩn cả cuộn từ lời gợi, nói rõ cho cả hai và số tấm bỏ qua', await recall() === null)
  await q.getByRole('button', { name: /Hoàn tác/ }).tap(); await q.getByText('Đã gợi lại như cũ').waitFor(); ok('hoàn tác từ lời báo', (await hidden(p)).total === 1)
  /* Từ ngăn các cuộn, trên máy tính */
  await p.goto(`${U}/?cuon=${reel}`); await p.waitForLoadState('networkidle'); await btn(p, 'Đổi cuộn').click(); await p.waitForTimeout(500); await shot(p, 'ngan'); await btn(p, 'Đừng gợi lại cả cuộn').click(); await p.getByText(/Sẽ không gợi lại \d+ tấm/).waitFor(); ok('ẩn cuộn đang bày', (await hidden(p)).total === N + 1)
  /* Trang danh sách */
  for (const [c, name, w] of [[p, 'trang', 1440], [q, 'm-trang', 390]]) { await c.goto(`${U}/khong-goi-lai`); await c.waitForLoadState('networkidle'); await c.locator('.tile').first().waitFor(); await c.waitForTimeout(500); await shot(c, name); ok(`danh sách ở ${w}px: đủ 120 tấm đầu, không tràn`, await c.locator('.tile').count() === 120 && await c.evaluate(() => document.documentElement.scrollWidth <= innerWidth)) }
  ok('nút từ 44px', await q.evaluate(() => [...document.querySelectorAll('button, a')].filter(e => e.checkVisibility()).every(e => e.getBoundingClientRect().height >= 43.5)))
  await btn(q, 'Xem thêm').tap(); await q.getByText(`Đang hiện 240 trên ${N + 1} tấm`).waitFor(); ok('xem thêm trang sau', await q.locator('.tile').count() === 240)
  await q.evaluate(() => scrollTo(0, 0)); await q.locator('.tile').nth(0).tap(); await q.locator('.tile').nth(1).tap(); await btn(q, 'Gợi lại 2 tấm').tap(); await q.getByText('Sẽ gợi lại 2 tấm cho cả hai người').waitFor(); await shot(q, 'm-bat'); ok('bật lại vài tấm', (await hidden(p)).total === N - 1)
  await q.getByRole('button', { name: /Hoàn tác/ }).tap(); await q.getByText('Đã thôi gợi lại như cũ').waitFor(); ok('hoàn tác việc bật lại', (await hidden(p)).total === N + 1)
  await q.setViewportSize({ width: 360, height: 740 }); await q.waitForTimeout(300); await shot(q, 'm360-trang'); ok('360px không tràn', await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await btn(q, `Gợi lại cả ${N + 1} tấm`).tap(); await q.getByText('Chưa có tấm nào.').waitFor({ timeout: 15000 }); await shot(q, 'm360-trong'); ok('bật lại cả nhóm, kể cả tấm chưa hiện trên trang', (await hidden(p)).total === 0 && (await recall())?.years === 3)
  /* Kho phim: các tấm đang chọn */
  await p.goto(`${U}/kho`); await p.locator('.tile').first().waitFor(); await btn(p, 'Chọn nhiều').click(); await p.locator('.tile').nth(0).click(); await p.locator('.tile').nth(1).click(); await p.waitForTimeout(300); await shot(p, 'kho-chon'); await btn(p, 'Việc khác').click(); await btn(p, 'Đừng gợi lại').click(); await p.getByText('Sẽ không gợi lại 2 tấm cho cả hai người').waitFor(); ok('ẩn các tấm đang chọn trong Kho phim', (await hidden(p)).total === 2)
  await q.goto(`${U}/kho`); await q.locator('.tile').first().waitFor(); await btn(q, 'Chọn nhiều').tap(); await q.locator('.tile').nth(0).tap(); await q.waitForTimeout(300); await shot(q, 'm360-kho-chon'); ok('thanh việc ở 360px không tràn', await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.acts .btn')].every(e => e.getBoundingClientRect().right <= innerWidth + 1)))
  /* Cài đặt */
  await q.setViewportSize(phone.viewport); await q.goto(`${U}/settings`); await q.getByText('Có 2 tấm không được gợi lại').waitFor({ timeout: 8000 }); await q.getByRole('heading', { name: 'Những tấm không gợi lại' }).scrollIntoViewIfNeeded(); await shot(q, 'm-cai-dat'); await q.getByRole('link', { name: 'Xem những tấm này' }).tap(); await q.waitForURL('**/khong-goi-lai'); ok('có số tấm và lối vào từ Cài đặt', true)
  await q.route(/hidden=1/, r => r.fulfill({ status: 500, json: {} })); await q.goto(`${U}/settings`); await q.waitForLoadState('networkidle'); await q.getByRole('link', { name: 'Xem những tấm này' }).tap(); await btn(q, 'Tải lại').waitFor({ timeout: 8000 }); ok('danh sách lỗi thì báo và cho tải lại, không giả vờ là trống', await q.getByText('Chưa có tấm nào').count() === 0)
  await q.unroute(/hidden=1/); await btn(q, 'Tải lại').tap(); await q.locator('.tile').first().waitFor(); ok('tải lại thì có', await q.locator('.tile').count() === 2)
  const axe = readFileSync('node_modules/axe-core/axe.min.js', 'utf8'), wrong = []
  for (const theme of ['light', 'dark']) { await p.addInitScript(t => localStorage.setItem('light', t), theme); await p.goto(`${U}/khong-goi-lai`); await p.waitForTimeout(700); await p.evaluate(axe); wrong.push(...await p.evaluate(() => axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] }).then(r => r.violations.map(v => [v.id, v.nodes[0].target.join(' ')])))) }
  ok('khả năng tiếp cận, sáng và tối', !wrong.length, wrong)
  void near
}
catch (e) { ok('chạy hết bài', false, e.message.slice(0, 600)) }
finally { sql(`delete from public.memories where couple_id = '${couple}' and client_key = 'goi-lai'; delete from public.reels where couple_id = '${couple}'; delete from public.rolls where couple_id = '${couple}';`); await browser.close() }
console.log(bad ? `${bad} mục hỏng` : 'Tất cả đạt'); process.exitCode = bad ? 1 : 0
