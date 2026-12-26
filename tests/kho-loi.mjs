// Kho tệp hoặc database trục trặc giữa chừng: gói ZIP thiếu tệp, lượt tải bị hủy, sửa nhiều tấm hỏng nửa đường.
// Cần npm run local và npm run build; tự bật máy chủ riêng ở 4312. Chạy: node --env-file=.env.local tests/kho-loi.mjs [thư mục ảnh chụp]
import { spawn } from 'node:child_process'
import { randomBytes, randomUUID } from 'node:crypto'
import { createServer, request } from 'node:http'
import { crc32 } from 'node:zlib'
import { createClient } from '@supabase/supabase-js'
import { AwsClient } from 'aws4fetch'
import { chromium } from 'playwright-core'
import sharp from 'sharp'

const env = process.env, U = 'http://localhost:4312', OUT = process.argv[2]
let bad = 0
const ok = (n, p, x = '') => { if (!p) bad++; console.log(`${p ? 'ĐẠT ' : 'HỎNG'} ${n} ${p ? '' : JSON.stringify(x)}`) }

/* Đứng trước kho và database thật; block quyết định lượt gọi nào bị trả 500, after chạy khi kho đã làm xong mà chưa kịp trả lời */
let block = () => false, after = null
const front = (target, port) => {
  const real = new URL(target)
  const server = createServer((q, r) => {
    if (block(q)) { q.resume(); r.writeHead(500, { 'content-type': 'application/xml' }); return r.end('<Error><Code>InternalError</Code></Error>') }
    const up = request({ host: real.hostname, port: real.port, path: q.url, method: q.method, headers: q.headers }, async (s) => { if (after) await after(q); r.writeHead(s.statusCode, s.headers); s.pipe(r) })
    up.on('error', () => r.destroy()); q.pipe(up)
  })
  return new Promise(ok => server.listen(port, '127.0.0.1', () => ok(server)))
}
const proxies = [await front(env.S3_ENDPOINT, 4313), await front(env.SUPABASE_URL, 4314)]
const app = spawn(process.execPath, ['.output/server/index.mjs'], { env: { ...env, PORT: '4312', S3_ENDPOINT: 'http://127.0.0.1:4313', SUPABASE_URL: 'http://127.0.0.1:4314' }, stdio: ['ignore', 'ignore', 'pipe'] })
let log = ''; app.stderr.on('data', (d) => { log += d })
process.on('exit', () => app.kill())
for (let i = 0; i < 60 && !await fetch(`${U}/login`).then(() => true, () => false); i++) await new Promise(r => setTimeout(r, 500))
const born = Date.now()

const browser = await chromium.launch({ channel: process.platform === 'win32' ? 'msedge' : 'chrome' })
const p = await (await browser.newContext({ viewport: { width: 1280, height: 860 }, colorScheme: 'light' })).newPage()
p.on('pageerror', e => ok('lỗi JS', false, e.message))
const call = (method, path, data) => p.request.fetch(U + path, { method, data, headers: { origin: U } }).then(async r => ({ status: r.status(), data: await r.json().catch(() => null) }))
await call('POST', '/api/auth/signup', { email: `t${randomBytes(6).toString('hex')}@example.com`, password: 'mot-cau-dai-de-nho', name: 'An' })
const db = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } })
const aws = new AwsClient({ accessKeyId: env.S3_ACCESS_KEY_ID, secretAccessKey: env.S3_SECRET_ACCESS_KEY, region: env.S3_REGION, service: 's3' }), root = `${env.S3_ENDPOINT.replace(/\/$/, '')}/${env.S3_BUCKET}`
const erase = key => aws.fetch(`${root}/${key}`, { method: 'DELETE' })
/** Mọi tệp và lượt tải nhiều phần còn trên kho của một tấm */
const files = async id => [...(await (await aws.fetch(`${root}?list-type=2&prefix=${couple}/${id}/`)).text()).matchAll(/<Key>([^<]*)/g)].map(m => m[1])
const parts = async id => [...(await (await aws.fetch(`${root}?uploads&prefix=${couple}/${id}/`)).text()).matchAll(/<UploadId>/g)].length
let n = 0
const pic = (year = 2024) => sharp({ create: { width: 640, height: 480, channels: 3, background: `hsl(${++n * 47},55%,45%)` } }).composite([{ input: randomBytes(48), raw: { width: 4, height: 4, channels: 3 }, left: 0, top: 0 }]).withExif({ IFD2: { DateTimeOriginal: `${year}:05:01 10:${10 + n}:00` } }).jpeg().toBuffer()
const start = async (buf, key = randomBytes(8).toString('hex')) => {
  const t = (await call('POST', '/api/uploads', { name: `a${n}.jpg`, size: buf.length, key })).data
  const { urls } = (await call('POST', `/api/uploads/${t.id}/parts`, { parts: [1] })).data; await fetch(urls[0], { method: 'PUT', body: buf })
  return t.id
}
const send = async (buf) => { const id = await start(buf); return { id, ...await call('POST', `/api/uploads/${id}/complete`, {}) } }
/** Đọc theo mục lục, kiểm mã CRC */
const unzip = (b) => {
  const end = b.lastIndexOf(Buffer.from('PK\x05\x06', 'latin1')), out = {}
  for (let at = b.readUInt32LE(end + 16), i = b.readUInt16LE(end + 10); i--;) {
    const k = b.readUInt16LE(at + 28), size = b.readUInt32LE(at + 24), head = b.readUInt32LE(at + 42), from = head + 30 + b.readUInt16LE(head + 26) + b.readUInt16LE(head + 28), body = b.subarray(from, from + size)
    if (crc32(body) !== b.readUInt32LE(at + 16)) throw new Error('crc')
    out[b.toString('utf8', at + 46, at + 46 + k)] = body; at += 46 + k + b.readUInt16LE(at + 30) + b.readUInt16LE(at + 32)
  }
  return out
}
const pack = async (path) => {
  try { const r = await p.request.get(`${U}/api/export/${path}`); return { status: r.status(), name: r.headers()['content-disposition'] ?? '', list: r.ok() ? unzip(await r.body()) : null, code: r.ok() ? null : (await r.json()).data?.code } }
  catch (e) { return { status: 0, broken: e.message.split('\n')[0] } }
}
const json = (z, end) => JSON.parse(Object.entries(z.list ?? {}).find(([k]) => k.endsWith(end))?.[1] ?? '[]')
const isGet = q => q.method === 'GET' || q.method === 'HEAD'

const pics = []; for (let i = 0; i < 4; i++) pics.push(await send(await pic()))
const [a, b, c] = pics.map(v => v.id), couple = (await db.from('memories').select('couple_id').eq('id', a).single()).data.couple_id
ok('có ảnh để thử', pics.every(v => v.status === 200))

/* 1. Gói ZIP */
await call('PUT', `/api/memories/${b}/note`, { text: 'Đừng để mất lời này' }); await erase(`${couple}/${b}/original`)
const z = await pack('2024'), shots = Object.keys(z.list ?? {}).filter(k => k.endsWith('.jpg')), note = z.list && Object.entries(z.list).find(([k]) => /THIEU/.test(k))?.[1].toString()
ok('mất một tệp thì gói vẫn tải xong, đủ các tấm còn lại', z.status === 200 && shots.length === 3, z)
ok('tên gói và tờ kê nói rõ tấm nào thiếu', /thieu-1-tam/.test(z.name) && /a2\.jpg/.test(note ?? ''), [z.name, note])
const kept = json(z, 'ghi-chu.json').filter(v => v.thieu_tep); ok('ghi chú của tấm thiếu vẫn còn trong gói', kept.length === 1 && kept[0].ghi_chu[0]?.loi === 'Đừng để mất lời này', kept)
block = q => isGet(q) && q.url.includes(`${c}/original`); const zDown = await pack('2024'); block = () => false
ok('kho đang lỗi thì báo lỗi, không giao gói và không nói là mất ảnh', zDown.status === 502 && zDown.code === 'storage', zDown)
block = q => isGet(q) && q.url.includes(`${c}/original`) && !q.headers.range; const t0 = Date.now(), zCut = await pack('2024'); block = () => false
ok('kho hỏng giữa chừng thì lượt tải đứt ngay, không treo', zCut.status === 0 && Date.now() - t0 < 10000, [zCut.status, Date.now() - t0])
const whole = await send(await pic(2022)), zOk = await pack('2022'); ok('không thiếu gì thì gói như cũ', whole.status === 200 && Object.keys(zOk.list).length === 2 && zOk.name.includes('ky-niem-2022.zip'), zOk.name)
// Thư ghi âm: hai lá đã mở, một lá mất tệp
const day = k => new Date(Date.now() + 7 * 3600e3 + k * 864e5).toISOString().slice(0, 10), mails = []
for (let i = 0; i < 2; i++) { const body = randomBytes(64), l = (await call('POST', '/api/letters', { kind: 'audio', mime: 'audio/mp4', bytes: 64, opensOn: day(9) })).data; await fetch(l.url, { method: 'PUT', body }); await call('POST', `/api/letters/${l.id}/seal`, {}); mails.push(l.id) }
await db.from('letters').update({ opens_on: day(0) }).in('id', mails); for (const id of mails) await call('GET', `/api/letters/${id}`)
const letterFile = [...(await (await aws.fetch(`${root}?list-type=2&prefix=${couple}/`)).text()).matchAll(/<Key>([^<]*)/g)].map(m => m[1]).find(k => k.includes(mails[0]))
await erase(letterFile); const zl = await pack('thu')
ok('gói thư cũng vậy: đủ lá còn lại, kê lá thiếu', zl.status === 200 && Object.keys(zl.list).filter(k => k.endsWith('.m4a')).length === 1 && /thieu-1-la/.test(zl.name) && json(zl, 'thu.json').thu.filter(v => v.thieu_tep).length === 1, zl)
block = q => isGet(q) && q.url.includes(mails[1]); const zlDown = await pack('thu'); block = () => false; ok('kho lỗi thì gói thư cũng báo lỗi', zlDown.status === 502 && zlDown.code === 'storage', zlDown)

/* 2. Tệp mồ côi: hoặc tệp không còn, hoặc còn một dòng để lượt dọn sau biết đường tìm */
const noErase = q => q.method === 'DELETE' && !q.url.startsWith('/rest'), row = async id => (await db.from('memories').select('id, status, purging_at').eq('id', id).maybeSingle()).data, traced = async id => !!await row(id) || (await files(id)).length + await parts(id) === 0
block = noErase
const broken = (await send(Buffer.concat([(await pic()).subarray(0, 300), Buffer.from('rác')]))); ok('ảnh hỏng, kho không cho xóa: còn dấu vết để dọn', broken.data?.data?.code === 'bad_image' && await traced(broken.id), [broken.data?.data, await files(broken.id)])
const quit = await start(await pic()), q1 = await call('DELETE', `/api/uploads/${quit}`); ok('hủy lượt tải, kho không cho xóa: còn dấu vết để dọn', q1.status === 200 && await traced(quit), [q1, await parts(quit)])
const same = await pic(), first = await send(same), twin = await send(same); ok('ảnh trùng, kho không cho xóa: còn dấu vết để dọn', first.status === 200 && twin.data?.duplicateOf === first.id && await traced(twin.id), [twin.data, await files(twin.id)])
block = () => false
// Hủy đúng lúc máy chủ đang tráng: bản hiển thị ghi lên kho sau khi lệnh hủy đã dọn xong
const late = await start(await pic()); let cancelled
after = async (q) => { if (q.method === 'GET' && q.url.includes(`${late}/original`) && !q.url.includes('uploadId') && !cancelled && q.headers.range === undefined) { cancelled = call('DELETE', `/api/uploads/${late}`); await cancelled } }
const lateDone = await call('POST', `/api/uploads/${late}/complete`, {}); after = null
ok('hủy lúc đang tráng: không thành ảnh trong kho, còn dấu vết để dọn', !!cancelled && lateDone.status === 404 && (await row(late))?.status !== 'ready' && await traced(late), [lateDone, await row(late), await files(late)])
// Kho lỗi lúc nối lại lượt tải: không được bỏ lượt cũ
const buf = await pic(), key = randomBytes(8).toString('hex'), half = await start(buf, key)
block = q => q.method === 'GET' && q.url.includes('uploadId'); const again = await call('POST', '/api/uploads', { name: 'a.jpg', size: buf.length, key }); block = () => false
const back = await call('POST', '/api/uploads', { name: 'a.jpg', size: buf.length, key }); ok('kho lỗi lúc nối lại thì báo lỗi, hết lỗi vẫn nối tiếp được', again.status === 502 && back.data.id === half && back.data.done.length === 1, [again, back])
// Ghép xong mà database chưa kịp ghi: lượt tải lại phải dọn được tệp đã ghép
const buf2 = await pic(), key2 = randomBytes(8).toString('hex'), lost = await start(buf2, key2)
block = q => q.method === 'PATCH' && q.url.startsWith('/rest/v1/memories'); await call('POST', `/api/uploads/${lost}/complete`, {}); block = () => false
const redo = await call('POST', '/api/uploads', { name: 'a.jpg', size: buf2.length, key: key2 }); ok('ghép xong mà chưa kịp ghi lại: tải lại được, tệp cũ không mồ côi', redo.status === 200 && redo.data.id !== lost && await traced(lost), [redo, await files(lost)])

/* 3. Sửa nơi chụp nhiều tấm. 600 dòng, ghi thẳng vào database cho nhanh */
const me = (await db.from('memories').select('uploaded_by').eq('id', a).single()).data.uploaded_by, reel = (await call('GET', '/api/reels')).data[0]?.id
const lots = Array.from({ length: 600 }, () => randomUUID())
for (let i = 0; i < 600; i += 200) { const l = lots.slice(i, i + 200); await db.from('memories').insert(l.map((id, k) => ({ id, couple_id: couple, uploaded_by: me, status: 'ready', file_name: 'x.jpg', mime: 'image/jpeg', bytes: 1, client_key: id, sha256: id, width: 4, height: 3, blur: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=', place: 'Nơi cũ', place_from: 'user', taken_at: `2021-03-04T10:00:${String((i + k) % 60).padStart(2, '0')}` }))); const r = await db.from('reel_items').insert(l.map(id => ({ reel_id: reel, memory_id: id }))); if (r.error) ok('xếp ảnh thử vào cuộn', false, r.error) }
const at = async place => (await db.from('memories').select('id', { count: 'exact', head: true }).eq('couple_id', couple).eq('file_name', 'x.jpg').eq('place', place)).count
const writes = q => (q.method === 'PATCH' && q.url.startsWith('/rest/v1/memories')) || q.url.startsWith('/rest/v1/rpc/set_place')
let w = 0; block = q => writes(q) && ++w === 2; const r250 = await call('POST', '/api/memories/bulk', { do: 'place', ids: lots.slice(0, 250), place: 'Đại Nội' }); block = () => false
const moved = await at('Đại Nội'); ok('một lượt sửa nơi chụp: đổi hết hoặc không đổi gì', moved === (r250.status === 200 ? 250 : 0), [r250.status, moved]); await db.from('memories').update({ place: 'Nơi cũ' }).eq('couple_id', couple).eq('file_name', 'x.jpg')
// Trên giao diện, quá 500 tấm thì chia lượt: lượt sau hỏng vẫn phải hoàn tác được lượt trước
const btn = name => p.getByRole('button', { name, exact: true })
await p.goto(`${U}/kho`); await p.locator('.tile').first().waitFor(); await btn('Chọn nhiều').click(); await p.locator(`#r-${reel}`).getByRole('button', { name: 'Chọn cả cuộn' }).click(); await p.getByText(/Đã chọn 60\d tấm/).waitFor()
const total = Number((await p.getByText(/Đã chọn 60\d tấm/).innerText()).match(/\d+/)[0])
if (await btn('Việc khác').count()) await btn('Việc khác').click()
await btn('Sửa ngày, nơi chụp').click(); await p.locator('#many-place').fill('Đại Nội')
let asks = 0; await p.route('**/api/memories/bulk', r => ++asks === 2 ? r.fulfill({ status: 500, json: { data: { code: 'server' } } }) : r.continue())
await btn('Lưu nơi chụp').click(); await p.getByText(`500 trên ${total} tấm`).waitFor({ timeout: 10000 }).then(() => ok('nói rõ đã sửa được bao nhiêu', true), () => ok('nói rõ đã sửa được bao nhiêu', false)); if (OUT) await p.screenshot({ path: `${OUT}/hong-nua-chung.png` })
const some = await at('Đại Nội'), undo = p.getByRole('button', { name: /Hoàn tác/ })
if (await undo.count()) { await undo.click(); await p.getByText('Đã trả về như cũ').waitFor() }
ok('hoàn tác đúng phần đã đổi', some >= 490 && await at('Nơi cũ') === 600, [some, await at('Nơi cũ')])
await btn('Lưu nơi chụp').click(); await p.getByText(new RegExp(`Đã sửa nơi chụp của ${total - 500} tấm`)).waitFor({ timeout: 10000 }).then(() => ok('bấm lại thì chỉ sửa những tấm còn chọn', true), () => ok('bấm lại thì chỉ sửa những tấm còn chọn', false))

/* Lượt dọn thật: dọn hết tệp mồ côi, không đụng ảnh đang dùng và lượt tải đang chạy */
const orphan = [broken.id, quit, twin.id, late, lost]; const fresh = await start(await pic()), just = await start(await pic()); await call('DELETE', `/api/uploads/${just}`)
await db.from('memories').update({ purging_at: new Date(Date.now() - 2 * 3600e3).toISOString() }).in('id', orphan).eq('status', 'failed')
await new Promise(r => setTimeout(r, Math.max(0, 75e3 - (Date.now() - born))))
if (/\[sweep\]|\[purge\]/.test(log)) console.log(log.split('\n').filter(l => /sweep|purge/.test(l)).slice(0, 5).join('\n'))
const rest = []; for (const id of orphan) rest.push([(await files(id)).length, await parts(id), !!await row(id)])
ok('lượt dọn xóa hết tệp mồ côi rồi mới xóa dòng', rest.every(([f, m, r]) => !f && !m && !r), rest)
ok('ảnh đang dùng còn nguyên', (await files(a)).length === 3 && (await files(first.id)).length === 3 && (await row(a)).status === 'ready')
ok('lượt tải đang chạy không bị đụng', await parts(fresh) === 1 && (await call('POST', `/api/uploads/${fresh}/complete`, {})).status === 200)
ok('lượt vừa hủy chưa tới một giờ thì để đó', (await row(just))?.status === 'failed', await row(just))
await browser.close(); app.kill(); for (const x of proxies) { x.close(); x.closeAllConnections() }
console.log(bad ? `${bad} mục hỏng` : 'Tất cả đạt'); process.exitCode = bad ? 1 : 0
