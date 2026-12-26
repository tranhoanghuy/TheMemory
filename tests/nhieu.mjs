// Kho lớn: chuyển hàng nghìn tấm trong một lần, sửa hàng loạt bỏ qua tấm chờ tráng, gói ZIP nhiều tệp.
// Cần npm run local và bản build đang chạy. Chạy: node --env-file=.env.local tests/nhieu.mjs [thư mục ảnh chụp]
import { randomBytes, randomUUID } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { AwsClient } from 'aws4fetch'
import { chromium } from 'playwright-core'

const e = process.env, U = e.URL ?? 'http://localhost:4311', OUT = process.argv[2]
let bad = 0
const ok = (name, pass, extra = '') => { if (!pass) bad++; console.log(`${pass ? 'ĐẠT ' : 'HỎNG'} ${name} ${pass ? '' : JSON.stringify(extra)?.slice(0, 600)}`) }
const db = createClient(e.SUPABASE_URL, e.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } }), must = (r) => { if (r.error) throw new Error(r.error.message); return r.data }
const aws = new AwsClient({ accessKeyId: e.S3_ACCESS_KEY_ID, secretAccessKey: e.S3_SECRET_ACCESS_KEY, region: e.S3_REGION, service: 's3' })
const browser = await chromium.launch({ channel: process.platform === 'win32' ? 'msedge' : 'chrome' }), p = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'light', serviceWorkers: 'block' })).newPage()
p.on('pageerror', x => ok('lỗi JS', false, x.message)); await p.addInitScript(() => { localStorage.setItem('intro', '1'); localStorage.setItem('soi', '1') })
const call = async (method, path, data) => { const r = await p.request.fetch(U + path, { method, data, headers: { origin: U } }); return { status: r.status(), data: await r.json().catch(() => null) } }
const email = `n${randomBytes(6).toString('hex')}@example.com`; await call('POST', '/api/auth/signup', { email, password: 'mot-cau-dai-de-nho', name: 'An' })
const user = must(await db.auth.admin.listUsers({ perPage: 1000 })).users.find(u => u.email === email).id, couple = must(await db.from('members').select('couple_id').eq('user_id', user).single()).couple_id

/** Ghi thẳng vào database cho nhanh; ảnh hiển thị không có nên chỉ thấy khung trống */
async function fill(n, year, more = {}) {
  const rows = Array.from({ length: n }, (_, i) => ({ id: randomUUID(), couple_id: couple, uploaded_by: user, status: 'ready', file_name: `t${i}.jpg`, mime: 'image/jpeg', bytes: 5, client_key: randomUUID(), sha256: randomBytes(32).toString('hex'), width: 900, height: 600, blur: '', taken_from: 'exif', taken_at: `${year}-05-01T${String(8 + Math.floor(i / 3600)).padStart(2, '0')}:${String(Math.floor(i / 60) % 60).padStart(2, '0')}:${String(i % 60).padStart(2, '0')}`, place: 'Huế', place_from: 'user', ...more }))
  const reel = must(await db.from('reels').insert({ couple_id: couple }).select('id').single()).id
  for (let i = 0; i < n; i += 500) { must(await db.from('memories').insert(rows.slice(i, i + 500)).select('id').limit(1)); must(await db.from('reel_items').insert(rows.slice(i, i + 500).map(m => ({ reel_id: reel, memory_id: m.id }))).select('reel_id').limit(1)) }
  return { reel, ids: rows.map(m => m.id) }
}
const reels = async () => (await call('GET', '/api/reels')).data, named = async t => (await reels()).filter(r => r.title === t)

/* ---------- chuyển 3000 tấm ---------- */
const big = await fill(3000, 2018)
await p.goto(`${U}/kho`, { waitUntil: 'networkidle' }); await p.getByRole('button', { name: /^Chọn/ }).first().waitFor()
let sent = 0
const down = r => { sent++; return sent === 1 ? r.abort() : r.continue() }
await p.route('**/api/memories/bulk', down)
await p.getByRole('button', { name: /^Chọn/ }).first().click()
await p.getByRole('button', { name: 'Chọn cả cuộn', exact: true }).click(); await p.getByText('Đã chọn 3000 tấm').waitFor({ timeout: 60e3 }); await p.waitForTimeout(500)
await p.getByRole('button', { name: 'Chuyển cuộn', exact: true }).click(); const sheet = p.locator('dialog[open]'); await sheet.locator('input').first().fill('Gom về đây'); const go = sheet.locator('form button').first()
await go.click(); await p.getByText('Mất mạng giữa chừng').waitFor(); ok('đứt mạng thì chưa có cuộn nào sinh ra', !(await named('Gom về đây')).length)
const t0 = Date.now(); await go.click(); for (let i = 0; i < 100 && !(await named('Gom về đây')).length; i++) await p.waitForTimeout(200)
const now = await named('Gom về đây'); ok('bấm lại thì có đúng một cuộn, đủ 3000 tấm', now.length === 1 && now[0].total === 3000 && sent === 2, [now.map(r => r.total), sent]); console.log(`     | chuyển 3000 tấm: ${Date.now() - t0} ms`)
if (OUT) await p.screenshot({ path: `${OUT}/nhieu.png` })
await p.getByRole('button', { name: 'Hoàn tác', exact: true }).click(); for (let i = 0; i < 100 && (await named('Gom về đây')).length; i++) await p.waitForTimeout(200)
ok('hoàn tác trả đủ 3000 tấm về cuộn cũ', !(await named('Gom về đây')).length && (await reels()).find(r => r.id === big.reel)?.total === 3000, (await reels()).map(r => [r.title, r.total]))
// Máy chủ làm xong nhưng câu trả lời bị mất: người dùng bấm lại
const again = { do: 'move', ids: big.ids, title: 'Mất câu trả lời' }; await call('POST', '/api/memories/bulk', again); await call('POST', '/api/memories/bulk', again); ok('chuyển hai lần liền cũng chỉ còn một cuộn', (await named('Mất câu trả lời')).length === 1)

/* ---------- tấm đang chờ tráng ---------- */
const roll = must(await db.from('rolls').insert({ couple_id: couple, author: user, opens_at: new Date(Date.now() + 864e5).toISOString() }).select('id').single()).id
const hid = await fill(3, 2020, { waiting: true, roll_id: roll, place: 'Chỗ bí mật' }), open = await fill(2, 2021), mixed = [...hid.ids, ...open.ids]
const state = async () => JSON.stringify([must(await db.from('memories').select('id, taken_at, place').in('id', hid.ids).order('id')), must(await db.from('reel_items').select('reel_id, memory_id').in('memory_id', hid.ids).order('memory_id'))]), before = await state()
const bulk = b => call('POST', '/api/memories/bulk', b)
const m1 = await bulk({ do: 'move', ids: mixed, title: 'Cuộn trộn' }); ok('chuyển cuộn chỉ chuyển tấm đã mở', (await named('Cuộn trộn'))[0]?.total === 2 && await state() === before, m1)
ok('bản chụp để hoàn tác không lộ tấm đang chờ', m1.data.was.items.length === 2 && !JSON.stringify(m1.data.was).includes('bí mật') && !JSON.stringify(m1.data.was).includes(hid.reel), m1.data.was)
const d1 = await bulk({ do: 'date', ids: mixed, date: '2022-02-02' }); ok('sửa ngày bỏ qua tấm đang chờ', d1.data.count === 2 && d1.data.was.items.length === 2 && await state() === before, d1)
const forged = { items: hid.ids.map(id => ({ id, reel: open.reel, place: 'x', place_from: 'user', taken_at: '2000-01-01T00:00:00', taken_from: 'user' })), reels: [] }; const f1 = await bulk({ do: 'back', was: forged }); ok('hoàn tác cũng không sửa được tấm đang chờ', f1.data.count === 0 && await state() === before, f1)
const m2 = await bulk({ do: 'move', ids: hid.ids, title: 'Cuộn rỗng' }); ok('chỉ toàn tấm đang chờ thì báo không thấy, không để lại cuộn rỗng', m2.status === 404 && !must(await db.from('reels').select('id').eq('couple_id', couple).eq('title', 'Cuộn rỗng')).length && await state() === before, m2)
await bulk({ do: 'back', was: d1.data.was }); await bulk({ do: 'back', was: m1.data.was }); ok('hoàn tác với tấm đã mở vẫn chạy', !(await named('Cuộn trộn')).length && (await reels()).find(r => r.id === open.reel)?.first?.startsWith('2021-05-01'))

/* ---------- ZIP nhiều tệp trên kho thật ---------- */
const many = await fill(260, 2019), lost = many.ids[77], put = [...many.ids].filter(id => id !== lost)
await Promise.all(Array.from({ length: 12 }, async () => { for (let id; (id = put.pop());) { const r = await aws.fetch(`${e.S3_ENDPOINT}/${e.S3_BUCKET}/${couple}/${id}/original`, { method: 'PUT', body: '12345' }); if (!r.ok) throw new Error(await r.text()) } }))
const z = await p.request.get(`${U}/api/export/2019`), body = await z.body(), text = body.toString('utf8'); ok('gói 260 tấm tải trọn, kê đúng một tấm thiếu', z.status() === 200 && Number(z.headers()['content-length']) === body.length && z.headers()['content-disposition'].includes('thieu-1-tam') && text.includes('- t77.jpg'), [z.status(), z.headers()['content-disposition']])

await browser.close(); console.log(bad ? `${bad} mục hỏng` : 'Tất cả đạt'); process.exitCode = bad ? 1 : 0
