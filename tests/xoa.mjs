// Xóa hẳn khi kho tệp trục trặc. Cần npm run local và npm run build; tự bật máy chủ riêng ở 4312. Mất hơn một phút vì chờ lượt dọn thật.
// Chạy: node --env-file=.env.local tests/xoa.mjs [thư mục ảnh chụp]
import { spawn } from 'node:child_process'
import { randomBytes, randomUUID } from 'node:crypto'
import { createServer, request } from 'node:http'
import { createClient } from '@supabase/supabase-js'
import { chromium } from 'playwright-core'
import sharp from 'sharp'

const env = process.env, U = 'http://localhost:4312', OUT = process.argv[2], real = new URL(env.S3_ENDPOINT)
let bad = 0
const ok = (n, p, x = '') => { if (!p) bad++; console.log(`${p ? 'ĐẠT ' : 'HỎNG'} ${n} ${p ? '' : JSON.stringify(x)}`) }

/* Đứng trước kho thật, trả 500 cho lệnh xóa những tệp có tên trong down */
const down = new Set(), asked = []
const proxy = createServer((q, r) => {
  if (q.method === 'DELETE') {
    asked.push(q.url)
    if ([...down].some(k => q.url.includes(k))) { q.resume(); r.writeHead(500); return r.end('<Error><Code>InternalError</Code></Error>') }
  }
  const up = request({ host: real.hostname, port: real.port, path: q.url, method: q.method, headers: q.headers }, (s) => { r.writeHead(s.statusCode, s.headers); s.pipe(r) })
  up.on('error', () => r.destroy()); q.pipe(up)
})
await new Promise(r => proxy.listen(4313, '127.0.0.1', r))
const app = spawn(process.execPath, ['.output/server/index.mjs'], { env: { ...env, PORT: '4312', S3_ENDPOINT: 'http://127.0.0.1:4313' }, stdio: ['ignore', 'ignore', 'pipe'] })
let log = ''; app.stderr.on('data', (d) => { log += d })
process.on('exit', () => app.kill())
for (let i = 0; i < 60 && !await fetch(`${U}/login`).then(() => true, () => false); i++) await new Promise(r => setTimeout(r, 500))
const born = Date.now()

const browser = await chromium.launch({ channel: process.platform === 'win32' ? 'msedge' : 'chrome' })
const p = await (await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, colorScheme: 'light' })).newPage()
p.on('pageerror', e => ok('lỗi JS', false, e.message))
const call = (method, path, data) => p.request.fetch(U + path, { method, data, headers: { origin: U } }).then(async r => ({ status: r.status(), data: await r.json().catch(() => null) }))
const email = `t${randomBytes(6).toString('hex')}@example.com`, password = 'mot-cau-dai-de-nho'
await call('POST', '/api/auth/signup', { email, password, name: 'An' })
const send = async (buf, finish = true) => {
  const t = (await call('POST', '/api/uploads', { name: 'a.jpg', size: buf.length, key: randomBytes(8).toString('hex') })).data
  const { urls } = (await call('POST', `/api/uploads/${t.id}/parts`, { parts: [1] })).data
  await fetch(urls[0], { method: 'PUT', body: buf })
  return finish ? { id: t.id, ...await call('POST', `/api/uploads/${t.id}/complete`, {}) } : { id: t.id }
}
let n = 0
const pic = () => sharp({ create: { width: 800, height: 600, channels: 3, background: `hsl(${++n * 47},55%,45%)` } }).composite([{ input: randomBytes(48), raw: { width: 4, height: 4, channels: 3 }, left: 0, top: 0 }]).withExif({ IFD2: { DateTimeOriginal: `2024:05:01 10:${10 + n}:00` } }).jpeg().toBuffer()
const db = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } })
const row = async id => (await db.from('memories').select('id, couple_id, deleted_at, purging_at').eq('id', id).maybeSingle()).data
const bulk = (what, ids) => call('POST', '/api/memories/bulk', { do: what, ids })
const s = []; for (let i = 0; i < 7; i++) s.push(await send(await pic()))
const [a, b, c, d, late, never, half] = s.map(v => v.id), link = id => s.find(v => v.id === id).data.memory, alive = async u => (await fetch(u)).status === 200
ok('có ảnh để thử', s.every(v => v.status === 200), s.map(v => v.status))

/* Luồng tải lên: xóa tệp dọn dẹp mà hỏng thì mã lỗi vẫn như cũ */
down.add('original')
ok('ảnh hỏng vẫn báo đúng lý do khi kho không cho xóa', (await send(Buffer.concat([(await pic()).subarray(0, 300), Buffer.from('rác')]))).data?.data?.code === 'bad_image')
down.clear()

/* Xóa hẳn khi kho lỗi ở một tấm */
await bulk('delete', [a, b, c]); down.add(`${a}/hi.webp`)
const seen = asked.length, r1 = await bulk('purge', [a, b])
ok('một tấm lỗi không chặn tấm khác, có báo số tấm lỗi', r1.data.count === 1 && r1.data.failed === 1 && !await row(b), r1.data)
ok('dòng dữ liệu còn, đã đánh dấu', !!(await row(a))?.purging_at)
ok('tấm không được chọn thì không đụng tới', asked.slice(seen).every(u => u.includes(a) || u.includes(b)) && !(await row(c)).purging_at)
const r2 = await bulk('restore', [a, c]); ok('khôi phục hàng loạt bỏ qua tấm đang xóa hẳn', r2.data.count === 1 && r2.data.purging === 1 && !!(await row(a)).deleted_at && !(await row(c)).deleted_at, r2.data)
const r3 = await call('PATCH', `/api/memories/${a}`, { deleted: false }); ok('khôi phục từng tấm bị từ chối', r3.status === 409 && r3.data.data.code === 'purging', r3)
const direct = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, { auth: { persistSession: false } }); await direct.auth.signInWithPassword({ email, password })
const e1 = (await direct.from('memories').update({ deleted_at: null }).eq('id', a).select()).error, e2 = (await direct.from('memories').update({ purging_at: null }).eq('id', a).select()).error
ok('sửa thẳng database cũng không khôi phục, không bỏ dấu được', e1?.code === '23514' && e2?.code === '42501' && !!(await row(a)).deleted_at, [e1, e2])

/* 500 tấm một lần, đúng mức tối đa của máy chủ */
const { couple_id: mine } = await row(a), { data: { user } } = await direct.auth.getUser()
const lots = Array.from({ length: 500 }, () => randomUUID()); await db.from('memories').insert(lots.map(id => ({ id, couple_id: mine, uploaded_by: user.id, status: 'ready', file_name: 'x.jpg', mime: 'image/jpeg', bytes: 1, client_key: id, sha256: id, width: 1, height: 1, blur: 'data:,' })))
const l1 = await call('POST', '/api/memories/bulk', { do: 'place', ids: lots, place: 'Huế' }), l2 = await bulk('delete', lots), l3 = await bulk('purge', lots)
ok('sửa, xóa, xóa hẳn được 500 tấm một lần', l1.data.count === 500 && l2.data.count === 500 && l3.data.count === 500 && l3.data.failed === 0, [l1, l2, l3].map(r => [r.status, r.data?.count]))

/* Thùng rác nói rõ */
await bulk('delete', [d]); await p.goto(`${U}/thung-rac`); await p.waitForLoadState('networkidle')
ok('Thùng rác báo số tấm chưa xóa được', await p.getByText('1 tấm chưa xóa xong').isVisible() && await p.locator('.tile', { has: p.locator('[data-text="đang xóa dở"]') }).count() === 1)
await p.locator(`.tile[data-id="${a}"]`).tap(); ok('chỉ chọn tấm xóa dở thì không mời khôi phục', await p.getByRole('button', { name: /^Khôi phục/ }).count() === 0 && await p.getByRole('button', { name: 'Xóa hẳn 1 tấm' }).count() === 1)
await p.locator(`.tile[data-id="${d}"]`).tap(); ok('chọn cả hai thì chỉ khôi phục tấm còn khôi phục được', await p.getByRole('button', { name: 'Khôi phục 1 tấm' }).isVisible())
if (OUT) await p.screenshot({ path: `${OUT}/m-rac.png` })
await p.getByRole('button', { name: 'Xóa hẳn 2 tấm' }).tap(); await p.waitForTimeout(300); if (OUT) await p.screenshot({ path: `${OUT}/m-rac-hoi.png` })
await p.locator('dialog[open]').getByRole('button', { name: 'Xóa hẳn 2 tấm' }).tap(); await p.getByText('Đã xóa hẳn 1 tấm. 1 tấm chưa xóa được').waitFor({ timeout: 8000 }).then(() => ok('báo kết quả từng phần', true), () => ok('báo kết quả từng phần', false))
ok('không tràn ngang ở 390 và 360px', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth) && (await p.setViewportSize({ width: 360, height: 740 }), await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)))

/* Lượt dọn tự động: hết lỗi thì làm nốt; một mục hỏng mãi không chặn mục khác */
const old = new Date(Date.now() - 31 * 864e5).toISOString(), couple = (await row(c)).couple_id
const stuck = (await send(await pic(), false)).id, stuckBad = (await send(await pic(), false)).id
const mail = async () => (await call('POST', '/api/letters', { kind: 'audio', mime: 'audio/mp4', bytes: 5, opensOn: new Date(Date.now() + 9 * 864e5).toISOString().slice(0, 10) })).data.id
const note = await mail(), noteBad = await mail()
await bulk('delete', [late, never, half]); await db.from('memories').update({ deleted_at: old }).in('id', [late, never]); await db.from('memories').update({ created_at: old }).in('id', [stuck, stuckBad]); await db.from('letters').update({ created_at: old }).in('id', [note, noteBad])
await db.from('memories').update({ purging_at: new Date().toISOString() }).eq('id', half) // máy chủ tắt ngay sau khi đánh dấu, chưa đủ 30 ngày
down.clear(); for (const id of [never, stuckBad, noteBad]) down.add(id)
await new Promise(r => setTimeout(r, Math.max(0, 62e3 - (Date.now() - born))))
const left = async () => (await db.from('memories').select('id').eq('couple_id', couple)).data.map(r => r.id)
for (let i = 0; i < 40 && !/\[sweep\]/.test(log); i++) await new Promise(r => setTimeout(r, 500))
const now = await left(), mails = (await db.from('letters').select('id').eq('couple_id', couple)).data.map(r => r.id)
ok('lượt dọn làm nốt tấm lỗi lần trước và tấm mới chỉ đánh dấu', !now.includes(a) && !now.includes(half) && !await alive(link(a).hi) && !await alive(link(half).sm), now)
ok('dọn tấm quá hạn, lượt tải dở và thư dở', !now.includes(late) && !now.includes(stuck) && !mails.includes(note))
ok('mục hỏng mãi thì còn nguyên dòng, đã đánh dấu', now.includes(never) && !!(await row(never)).purging_at && now.includes(stuckBad) && mails.includes(noteBad), [now, mails])
ok('tấm đang dùng không bị dọn', now.includes(c) && await alive(link(c).hi))
down.clear(); ok('thử lại bằng tay thì xong', (await bulk('purge', [never])).data.count === 1 && !await alive(link(never).hi)); await db.from('memories').delete().eq('id', stuckBad); await db.from('letters').delete().eq('id', noteBad)
await browser.close(); app.kill(); proxy.close(); proxy.closeAllConnections(); console.log(bad ? `${bad} mục hỏng` : 'Tất cả đạt'); process.exitCode = bad ? 1 : 0
