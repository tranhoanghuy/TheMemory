// Diễn tập khôi phục từ đầu tới cuối, trên Supabase và bucket RIÊNG do bài này tự dựng rồi tự dọn. Không đọc hay sửa dữ liệu đang có.
// Cần npm run local (để có kho S3) và npm run build. Chạy: node --env-file=.env.local tests/khoi-phuc.mjs [thư mục ảnh chụp]
import { execFileSync, spawn } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, request } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createClient } from '@supabase/supabase-js'
import { AwsClient } from 'aws4fetch'
import { chromium } from 'playwright-core'
import sharp from 'sharp'

const ID = 'the-memory-dien-tap', OUT = process.argv[2], tmp = mkdtempSync(join(tmpdir(), 'dien-tap-')), sao = join(tmp, 'sao'), cu = join(tmp, 'cu'), run = randomBytes(4).toString('hex')
let bad = 0
const ok = (n, p, x = '') => { if (!p) bad++; console.log(`${p ? 'ĐẠT ' : 'HỎNG'} ${n} ${p ? '' : typeof x === 'string' ? x : JSON.stringify(x)}`) }
const wait = ms => new Promise(r => setTimeout(r, ms))

/* ---------- stack riêng: tên và cổng khác hẳn bản đang dùng ---------- */
cpSync('supabase', join(tmp, 'supabase'), { recursive: true, filter: s => !/[\\/]\.(temp|branches)/.test(s) })
const conf = join(tmp, 'supabase/config.jsonc'), text = readFileSync(conf, 'utf8').replace('"project_id": "the-memory"', `"project_id": "${ID}"`).replace(/\b553(\d\d)\b/g, '563$1'); writeFileSync(conf, text)
if (!text.includes(`"project_id": "${ID}"`) || /\b553\d\d\b/.test(text)) throw new Error('Chưa tách được stack diễn tập, dừng để không đụng dữ liệu đang có')
const sb = (...a) => execFileSync(process.execPath, ['node_modules/supabase/dist/supabase.js', ...a, '--workdir', tmp], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 26 })
const psql = input => execFileSync('docker', ['exec', '-i', `supabase_db_${ID}`, 'psql', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1', '-q', '-At'], { input, encoding: 'utf8', maxBuffer: 1 << 26 })
const kids = new Set()
const base = { ...process.env }, aws = new AwsClient({ accessKeyId: base.S3_ACCESS_KEY_ID, secretAccessKey: base.S3_SECRET_ACCESS_KEY, region: base.S3_REGION, service: 's3' })
const buckets = []
async function bucket(name) { const b = `dien-tap-${run}-${name}`; const r = await aws.fetch(`${base.S3_ENDPOINT}/${b}`, { method: 'PUT' }); if (!r.ok) throw new Error(await r.text()); buckets.push(b); return b }
async function keysOf(b) { const x = await (await aws.fetch(`${base.S3_ENDPOINT}/${b}?list-type=2&max-keys=1000`)).text(); return [...x.matchAll(/<Key>([^<]*)/g)].map(m => m[1]) }
async function clean() {
  for (const k of kids) k.kill('SIGKILL')
  for (const b of buckets) { for (const k of await keysOf(b)) await aws.fetch(`${base.S3_ENDPOINT}/${b}/${k}`, { method: 'DELETE' }); await aws.fetch(`${base.S3_ENDPOINT}/${b}`, { method: 'DELETE' }) }
  try { sb('stop', '--no-backup') } catch (e) { console.error('Chưa tắt được stack diễn tập:', e.message) }
  rmSync(tmp, { recursive: true, force: true, maxRetries: 5 })
}

try {
  console.log('Dựng stack diễn tập, mất khoảng một phút'); sb('start', '-x', 'realtime,storage-api,imgproxy,mailpit,postgres-meta,studio,edge-runtime,logflare,vector,supavisor')
  const st = Object.fromEntries(sb('status', '-o', 'env').split(/\r?\n/).filter(l => l.includes('=')).map((l) => { const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1).replace(/^"|"$/g, '')] }))
  if (!st.API_URL.includes(':56321')) throw new Error(`Sai stack: ${st.API_URL}`)
  const envFor = b => ({ ...base, SUPABASE_URL: st.API_URL, SUPABASE_ANON_KEY: st.ANON_KEY, SUPABASE_SERVICE_ROLE_KEY: st.SERVICE_ROLE_KEY, S3_BUCKET: b })
  const db = createClient(st.API_URL, st.SERVICE_ROLE_KEY, { auth: { persistSession: false } })
  const must = (r) => { if (r.error) throw new Error(r.error.message); return r.data }
  const script = (name, b, args, more = {}) => new Promise((done) => {
    const c = spawn(process.execPath, [`scripts/${name}.mjs`, ...args], { env: { ...envFor(b), ...more.env } }); let out = '', err = ''
    kids.add(c); more.child?.(c); c.stdout.on('data', (d) => { out += d }); c.stderr.on('data', (d) => { err += d }); c.on('close', (code) => { kids.delete(c); done({ code, out, err, all: out + err }) })
  })
  const web = async (b, port) => {
    const c = spawn(process.execPath, ['.output/server/index.mjs'], { env: { ...envFor(b), PORT: String(port) }, stdio: 'ignore' }); kids.add(c)
    for (let i = 0; i < 80 && !await fetch(`http://localhost:${port}/login`).then(() => true, () => false); i++) await wait(400)
    return { U: `http://localhost:${port}`, stop: () => new Promise((r) => { c.on('close', r); c.kill('SIGKILL'); kids.delete(c) }) }
  }
  const browser = await chromium.launch({ channel: process.platform === 'win32' ? 'msedge' : 'chrome' })
  const person = async () => { const c = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'light' }), p = await c.newPage(); p.on('pageerror', e => ok('lỗi JS', false, e.message)); await p.addInitScript(() => { localStorage.setItem('intro', '1'); localStorage.setItem('soi', '1') }); return p }
  const caller = (p, U) => (method, path, data) => p.request.fetch(U + path, { method, data, headers: { origin: U } }).then(async r => ({ status: r.status(), data: await r.json().catch(() => null) }))

  /* ---------- kho nguồn ---------- */
  const src = await bucket('nguon'), A = await web(src, 4320), p = await person(), q = await person(), an = caller(p, A.U), binh = caller(q, A.U)
  const mails = [0, 1].map(() => `t${randomBytes(6).toString('hex')}@example.com`), password = 'mot-cau-dai-de-nho'
  await an('POST', '/api/auth/signup', { email: mails[0], password, name: 'An' }); await binh('POST', '/api/auth/signup', { email: mails[1], password, name: 'Bình', invite: (await an('POST', '/api/invite', {})).data.token })
  const send = async (buf, { name = 'anh.jpg', finish = true, frames } = {}) => {
    const t = (await an('POST', '/api/uploads', { name, size: buf.length, key: randomBytes(8).toString('hex') })).data, { urls } = (await an('POST', `/api/uploads/${t.id}/parts`, { parts: [1] })).data
    await fetch(urls[0], { method: 'PUT', body: buf }); if (!finish) return t.id
    const r = await an('POST', `/api/uploads/${t.id}/complete`, frames ? { frames } : {}); if (r.status !== 200) throw new Error(JSON.stringify(r)); return r.data.memory.id
  }
  let n = 0
  const pic = (day, turn) => sharp(`public/samples/0${[1, 2, 3, 5, 6, 8][n++ % 6]}-sm.webp`).composite([{ input: randomBytes(48), raw: { width: 4, height: 4, channels: 3 }, left: 0, top: 0 }]).withExif({ IFD0: turn ? { Orientation: '6' } : {}, IFD2: { DateTimeOriginal: `${day} 10:${10 + n}:00` } }).jpeg().toBuffer()
  await p.goto(`${A.U}/kho`)
  const clip = async (w, h) => Buffer.from(await p.evaluate(async ([w, h]) => {
    const c = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = c.getContext('2d'); let t = 0; const id = setInterval(() => { g.fillStyle = `hsl(${t += 9},60%,50%)`; g.fillRect(0, 0, w, h) }, 33)
    const rec = new MediaRecorder(c.captureStream(30), { mimeType: ['video/mp4;codecs=avc1.42001f', 'video/mp4;codecs=vp9', 'video/mp4'].find(m => MediaRecorder.isTypeSupported(m)) }), parts = []; rec.ondataavailable = e => parts.push(e.data); const end = new Promise(r => rec.onstop = r); rec.start(); await new Promise(r => setTimeout(r, 1500)); rec.stop(); await end; clearInterval(id)
    let s = ''; for (const b of new Uint8Array(await new Blob(parts).arrayBuffer())) s += String.fromCharCode(b); return btoa(s)
  }, [w, h]), 'base64')
  const frame = async (w, h) => (await sharp('public/samples/10-sm.webp').resize(w, h).jpeg().toBuffer()).toString('base64')
  const ids = []; for (let i = 0; i < 6; i++) ids.push(await send(await pic('2024:03:14', i === 2)))
  await send(await clip(640, 360), { name: 'ngang.mp4', frames: [await frame(640, 360)] }); const tall = await send(await clip(360, 640), { name: 'doc.mp4', frames: [await frame(360, 640)] })
  const late = await send(await pic('2023:01:02')), dying = await send(await pic('2022:01:02')), held = [await send(await pic('2025:06:01')), await send(await pic('2025:06:01'))], half = await send(await pic('2025:07:01'), { finish: false })
  await an('PUT', `/api/memories/${ids[0]}/note`, { text: 'Quên mang ô.' }); await binh('PUT', `/api/memories/${ids[0]}/note`, { text: 'Mà vui.' }); await an('PATCH', `/api/memories/${ids[1]}`, { favorite: true, recall: false, place: 'Lăng Cô' })
  const hue = (await an('GET', '/api/reels')).data.find(r => r.first?.startsWith('2024')); await an('PATCH', `/api/reels/${hue.id}`, { title: 'Huế, tháng Ba', pinned: true })
  await an('POST', `/api/memories/${ids[0]}/comments`, { text: 'Nhớ chỗ này không?' }); await binh('POST', `/api/memories/${ids[0]}/comments`, { text: 'Nhớ chứ.' }); await binh('PUT', `/api/memories/${ids[0]}/mark`, { mark: 'star' })
  const inHue = (await an('GET', `/api/memories?reel=${hue.id}`)).data.items.at(-1).id; ok('đặt được bìa trước khi sao lưu', (await an('PATCH', `/api/reels/${hue.id}`, { cover: inHue })).status === 200)
  await an('POST', '/api/plans', { title: 'Đi Đà Lạt', starts: new Date(Date.now() + 9 * 864e5).toISOString().slice(0, 10), ends: new Date(Date.now() + 12 * 864e5).toISOString().slice(0, 10) }); ok('chọn được tấm của chuyến', (await an('PUT', `/api/reels/${hue.id}/pick`, { memory: ids[3], seen: false })).status === 200)
  await an('POST', '/api/rolls', { ids: held }); await an('PUT', '/api/together', { since: '2023-08-11' }); await an('POST', '/api/shares', { ids: [ids[0]], title: 'Cho mẹ', days: 7 })
  const day = d => new Date(Date.now() + 7 * 3600e3 + d * 864e5).toISOString().slice(0, 10), voice = randomBytes(3000)
  const l1 = (await an('POST', '/api/letters', { kind: 'text', text: 'Thư đã tới ngày', opensOn: day(1) })).data.id, l2 = (await an('POST', '/api/letters', { kind: 'text', text: 'BÍ MẬT CHƯA TỚI NGÀY', opensOn: day(40) })).data.id
  const rec = async (seal) => { const r = (await an('POST', '/api/letters', { kind: 'audio', mime: 'audio/mp4', bytes: voice.length, opensOn: day(1) })).data; await fetch(r.url, { method: 'PUT', body: voice }); if (seal) await an('POST', `/api/letters/${r.id}/seal`, {}); return r.id }
  const l3 = await rec(true), l4 = await rec(false); await an('PUT', '/api/letters/draft', { text: 'Đang viết dở', opensOn: null })
  must(await db.from('letters').update({ opens_on: day(0) }).in('id', [l1, l3])); await an('GET', `/api/letters/${l1}`)
  // Những gì hai người thấy, bỏ link có chữ ký
  const strip = v => JSON.parse(JSON.stringify(v, (k, x) => typeof x === 'string' && x.startsWith('http') ? 'link' : x))
  const look = async (call) => { const o = {}; for (const path of ['/api/me', '/api/reels', '/api/memories?size=120', `/api/memories/${ids[0]}/comments`, '/api/plans', `/api/reels/${hue.id}/more`, '/api/letters', '/api/rolls']) o[path] = strip((await call('GET', path)).data); o.nam = (await call('GET', '/api/export')).data.years; o.thu = strip((await call('GET', `/api/letters/${l3 && l2}`)).status); return o }
  const before = [await look(an), await look(binh)]
  await A.stop()
  await an('GET', '/api/me').catch(() => {})
  // Đánh dấu sau khi tắt web, để lượt dọn tự động không chen vào
  const oldDay = new Date(Date.now() - 31 * 864e5).toISOString(); must(await db.from('memories').update({ deleted_at: oldDay }).eq('id', late)); must(await db.from('memories').update({ deleted_at: new Date().toISOString(), purging_at: new Date().toISOString() }).eq('id', dying))
  const couple = must(await db.from('couples').select('id'))[0].id, sha = new Map(must(await db.from('memories').select('id, sha256').eq('status', 'ready')).map(m => [m.id, m.sha256])), times = new Map(must(await db.from('memories').select('id, ready_at')).map(m => [m.id, m.ready_at])); await aws.fetch(`${base.S3_ENDPOINT}/${src}/${couple}/${dying}/hi.webp`, { method: 'DELETE' })
  // Hai tấm này không còn hiện trong kho
  for (const b of before) { b['/api/memories?size=120'].items = b['/api/memories?size=120'].items.filter(m => ![late, dying].includes(m.id)); b['/api/memories?size=120'].total -= 2; b['/api/reels'] = b['/api/reels'].filter(r => !/^202[23]/.test(r.first)); b.nam = b.nam.filter(y => ![2022, 2023].includes(y.year)) }

  /* ---------- sao lưu ---------- */
  const b1 = await script('backup', src, [sao]), b2 = await script('backup', src, [sao]), b3 = await script('backup', src, [sao, '--verify'])
  ok('sao lưu cả bản hiển thị, bỏ qua tấm đang xóa hẳn', b1.code === 0 && b1.out.includes('Bản hiển thị: chép mới 22') && !readdirSync(join(sao, 'tep', couple)).includes(dying), b1.all)
  ok('chạy lại không chép thừa, đối chiếu tốt', b2.out.includes('Chép mới 0 tệp') && b2.out.includes('chép mới 0,') && b3.code === 0 && !b3.out.includes('Thiếu'), b2.all + b3.all)
  const accounts = join(tmp, 'tai-khoan.sql'); sb('db', 'dump', '--local', '--data-only', '--schema', 'auth', '-f', accounts); ok('tệp tài khoản có người dùng', readFileSync(accounts, 'utf8').includes('INSERT INTO "auth"."users"'))
  // Bản sao kiểu cũ: chưa có bản hiển thị, chưa có cột đánh dấu và giờ vào kho, chưa có bảng letter_views
  cpSync(sao, cu, { recursive: true }); rmSync(join(cu, 'hien-thi.json')); for (const d of readdirSync(join(cu, 'tep', couple))) for (const s of ['sm', 'hi']) rmSync(join(cu, 'tep', couple, d, `${s}.webp`), { force: true })
  const newest = d => join(d, 'du-lieu', readdirSync(join(d, 'du-lieu')).sort().at(-1)), oldFile = newest(cu), j = JSON.parse(readFileSync(oldFile))
  j.memories = j.memories.filter(m => m.id !== dying).map(({ purging_at: _, ready_at: __, ...m }) => m); delete j.letter_views; j.letters.find(l => l.id === l1).opened_at = new Date().toISOString(); writeFileSync(oldFile, JSON.stringify(j))
  const b4 = await script('backup', src, [cu, '--verify']); ok('đối chiếu bản sao cũ: báo thiếu bản hiển thị, không báo mất ảnh gốc', b4.code === 0 && b4.out.includes('Thiếu bản hiển thị của 11 tấm') && !b4.err.includes('có vấn đề'), b4.all)
  const orig = join(sao, 'tep', couple, ids[5], 'original'), good = readFileSync(orig), flip = Buffer.from(good); flip[flip.length >> 1] ^= 255; writeFileSync(orig, flip); const b6 = await script('backup', src, [sao, '--verify']); writeFileSync(orig, good); ok('tệp gốc hỏng một byte thì phát hiện', b6.code === 1 && b6.err.includes('bản sao bị hỏng'), b6.all)
  const tape = join(sao, 'tep', couple, 'thu', l3), sound0 = readFileSync(tape); writeFileSync(tape, Buffer.from(sound0).fill(0, 1500, 1540)); const b7 = await script('backup', src, [sao, '--verify']); ok('thư ghi âm hỏng mà vẫn đúng dung lượng thì phát hiện', b7.code === 1 && b7.err.includes(l3), b7.all)
  writeFileSync(tape, sound0)
  const webp = join(sao, 'tep', couple, ids[3], 'sm.webp'), keep = readFileSync(webp); writeFileSync(webp, Buffer.from(keep).fill(0, 40, 44)); const b5 = await script('backup', src, [sao, '--verify']); writeFileSync(webp, keep); ok('bản hiển thị hỏng thì báo riêng', b5.code === 1 && b5.err.includes('bản hiển thị trong bản sao bị hỏng') && b5.out.includes('0 bản hiển thị') === false, b5.all)

  /* ---------- đích trống ---------- */
  const wipe = () => sb('db', 'reset', '--local'), rowsIn = async () => { let c = 0; for (const t of ['couples', 'members', 'memories', 'letters', 'rolls', 'reels']) c += (await db.from(t).select('*', { count: 'exact', head: true })).count; return c }
  const full = await script('restore', src, [sao, '--apply']); ok('không ghi đè lên kho đang có dữ liệu', full.code === 1 && full.err.includes('không trống') && !(await keysOf(src)).includes('khoi-phuc-dang-do.json'), full.all)
  wipe(); const dst = await bucket('dich')
  const r0 = await script('restore', dst, [sao]); ok('chưa nạp tài khoản thì dừng và nêu tên', r0.code === 1 && r0.err.includes('thiếu 2 tài khoản') && r0.err.includes('Bình'), r0.all)
  psql(readFileSync(accounts)); ok('nạp tài khoản giữ đúng mã cũ', psql('select count(*) from auth.users u join auth.identities i on i.user_id = u.id').trim() === '2')
  const r1 = await script('restore', dst, [sao]); console.log(r1.out.replace(/^/gm, '     | '))
  ok('chạy thử: báo đủ, không ghi gì', r1.code === 0 && r1.out.includes('11 ảnh và video') && r1.out.includes('1 tấm nằm trong thùng rác quá 30 ngày') && r1.out.includes('1 tấm đang tải dở, 1 tấm đang xóa hẳn, 1 thư chưa niêm phong') && r1.out.includes('Link chia sẻ và lời mời') && await rowsIn() === 0 && !(await keysOf(dst)).length, r1.all)
  writeFileSync(tape, Buffer.from(sound0).fill(0, 1500, 1540)); const r9 = await script('restore', dst, [sao]); writeFileSync(tape, sound0); ok('lệnh khôi phục cũng thấy thư ghi âm hỏng', r9.code === 1 && r9.err.includes(l3), r9.all)
  const one = join(sao, 'tep', couple, ids[4], 'original'), raw = readFileSync(one); writeFileSync(one, Buffer.from(raw).fill(7, 900, 904))
  const r2 = await script('restore', dst, [sao, '--apply']), r3 = await script('restore', dst, [sao, '--skip-bad']); writeFileSync(one, raw)
  ok('tệp gốc hỏng thì dừng trước khi ghi; --skip-bad thì bỏ đúng tấm đó', r2.code === 1 && r2.err.includes('hỏng, sai mã băm') && !(await keysOf(dst)).length && r3.code === 0 && r3.out.includes('10 ảnh và video'), r2.all + r3.all)

  /* ---------- đứt giữa chừng hai lần: lúc chép tệp và lúc nạp dữ liệu ---------- */
  const between = async (to, port, hit) => { let victim, puts = 0; const T = new URL(to), s = createServer((a, r) => { const h = hit(a, a.method === 'PUT' ? ++puts : puts); if (h > 1) { a.resume(); r.writeHead(h); return r.end() } if (h) { victim?.kill('SIGKILL'); return a.socket.destroy() } const u = request({ host: T.hostname, port: T.port, path: a.url, method: a.method, headers: a.headers }, (x) => { r.writeHead(x.statusCode, x.headers); x.pipe(r) }); u.on('error', () => r.destroy()); a.pipe(u) }); await new Promise(r => s.listen(port, '127.0.0.1', r)); return { env: `http://127.0.0.1:${port}`, child: (c) => { victim = c }, close: () => { s.close(); s.closeAllConnections() } } }
  const x1 = await between(base.S3_ENDPOINT, 4325, (a, k) => a.method === 'PUT' && k === 9), k1 = await script('restore', dst, [sao, '--apply'], { env: { S3_ENDPOINT: x1.env }, child: x1.child }); x1.close()
  const part = (await keysOf(dst)).length; ok('bị ngắt lúc chép tệp: database vẫn trống', k1.code !== 0 && part > 3 && part < 35 && await rowsIn() === 0, [k1, part])
  const again = await script('restore', dst, [sao, '--apply']); ok('đang dở thì --apply từ chối và chỉ sang --continue', again.code === 1 && again.err.includes('--continue'), again.all)
  const wrong = await script('restore', dst, [cu, '--continue']); ok('--continue với bản dữ liệu khác thì từ chối', wrong.code === 1 && wrong.err.includes('bản dữ liệu khác'), wrong.all)
  const refused = new Set(), x3 = await between(base.S3_ENDPOINT, 4324, (a, k) => { if (a.method !== 'PUT' || k < 5) return false; refused.add(a.url.split('?')[0]); return 403 }), k3 = await script('restore', dst, [sao, '--continue'], { env: { S3_ENDPOINT: x3.env } }), left3 = (await keysOf(dst)).length; await wait(1500); x3.close()
  ok('kho từ chối giữa lúc chép: mã 1, không chép thêm mục mới, chỉ sang --continue', k3.code === 1 && refused.size > 0 && refused.size <= 4 && k3.err.includes('chạy lại với --continue') && (await keysOf(dst)).length === left3 && left3 > part && await rowsIn() === 0, [k3, [...refused], part, left3])
  const x2 = await between(st.API_URL, 4326, a => a.method === 'POST' && a.url.includes('/rest/v1/reel_items')), k2 = await script('restore', dst, [sao, '--continue'], { env: { SUPABASE_URL: x2.env }, child: x2.child }); x2.close()
  ok('bị ngắt lần nữa lúc nạp dữ liệu', k2.code !== 0 && await rowsIn() > 0 && !(await db.from('reel_items').select('*', { count: 'exact', head: true })).count, k2.all)
  const stray = must(await db.from('couples').insert({}).select('id').single()).id, r4 = await script('restore', dst, [sao, '--continue']); ok('đích có dữ liệu lạ thì --continue dừng', r4.code === 1 && r4.err.includes('không thuộc bản sao'), r4.all); must(await db.from('couples').delete().eq('id', stray).select())
  const r5 = await script('restore', dst, [sao, '--continue']); ok('làm nốt thì xong, dấu dở được dọn', r5.code === 0 && !(await keysOf(dst)).includes('khoi-phuc-dang-do.json') && (await keysOf(dst)).length === 11 * 3 + 1, r5.all)
  const sum = await rowsIn(), r6 = await script('restore', dst, [sao, '--apply']), r7 = await script('restore', dst, [sao, '--continue']); ok('chạy lần hai bị từ chối, không sinh bản trùng', r6.code === 1 && r6.err.includes('không trống') && r7.code === 1 && await rowsIn() === sum, r6.all + r7.all)

  /* ---------- mở web trên kho vừa khôi phục ---------- */
  const check = async (b, port, label, views, old = false) => {
    const back = must(await db.from('memories').select('id, status, purging_at, created_at, ready_at')); ok(`${label}: ảnh cũ không thành ảnh mới`, back.every(m => m.ready_at && m.ready_at === (old ? m.created_at : times.get(m.id))), back)
    ok(`${label}: đủ tấm, không có tấm tải dở hay đang xóa hẳn`, back.length === 11 && !back.some(m => [half, dying].includes(m.id)) && !must(await db.from('letters').select('id')).some(l => l.id === l4), back.length)
    const wrongSha = []; for (const m of back) { const f = await aws.fetch(`${base.S3_ENDPOINT}/${b}/${couple}/${m.id}/original`); if (createHash('sha256').update(Buffer.from(await f.arrayBuffer())).digest('hex') !== sha.get(m.id)) wrongSha.push(m.id) } ok(`${label}: mã băm mọi tệp gốc khớp`, !wrongSha.length, wrongSha)
    const { U, stop } = await web(b, port), x = await person(), y = await person(), cx = caller(x, U), cy = caller(y, U)
    await x.goto(`${U}/login`); await x.waitForLoadState('networkidle'); await x.getByLabel('Email').fill(mails[0]); await x.getByLabel('Mật khẩu').fill(password); await x.locator('form button.main').first().click(); await x.waitForURL(`${U}/`); await cy('POST', '/api/auth/login', { email: mails[1], password })
    ok(`${label}: đăng nhập được bằng mật khẩu cũ`, (await cx('GET', '/api/me')).data.slot === 0 && (await cy('GET', '/api/me')).data.slot === 1)
    const now = [await look(cx), await look(cy)], differ = []; for (const i of [0, 1]) for (const k of Object.keys(now[i])) if (views(i, k) && JSON.stringify(now[i][k]) !== JSON.stringify(before[i][k])) differ.push([i, k, now[i][k], before[i][k]])
    ok(`${label}: cả hai thấy y như trước: ảnh, ghi chú, cuộn, thư, nháp, cuộn chờ, ngày quen`, !differ.length, JSON.stringify(differ).slice(0, 1500))
    ok(`${label}: thư chưa tới ngày vẫn khóa, thư tới ngày đọc được`, (await cx('GET', `/api/letters/${l2}`)).status === 404 && !JSON.stringify(now).includes('BÍ MẬT') && (await cy('GET', `/api/letters/${l1}`)).data.text === 'Thư đã tới ngày')
    const sound = (await cy('GET', `/api/letters/${l3}`)).data; ok(`${label}: thư ghi âm còn nguyên`, Buffer.from(await (await fetch(sound.url)).arrayBuffer()).equals(voice))
    await x.goto(U); await x.locator('.world .slide').first().waitFor(); await x.waitForLoadState('networkidle'); const got = await x.locator('.world .slide img').evaluateAll(l => l.map(i => i.naturalWidth)); ok(`${label}: Bàn sáng hiện đủ ảnh`, got.length === ids.length && got.every(Boolean), got); if (OUT) { mkdirSync(OUT, { recursive: true }); await x.waitForTimeout(600); await x.screenshot({ path: `${OUT}/${label.replaceAll(' ', '-')}.png` }) }
    const items = (await cx('GET', '/api/memories?size=120')).data.items, sizes = []; for (const m of items) for (const s of ['sm', 'hi']) { const r = await fetch(m[s]), g = await sharp(Buffer.from(await r.arrayBuffer())).metadata(); if (r.headers.get('content-type') !== 'image/webp' || g.exif || Math.abs(g.width / g.height - m.w / m.h) > .01 || (s === 'hi' && (g.width !== m.w || g.height !== m.h))) sizes.push([m.id, s, g.width, g.height, m.w, m.h]) } ok(`${label}: bản hiển thị đúng khổ, không còn EXIF`, !sizes.length, sizes)
    await x.goto(`${U}/kho`); await x.locator(`.tile[data-id="${tall}"]`).click(); const v = x.locator('.viewer video'); await v.waitFor(); ok(`${label}: video phát được`, await v.evaluate(async (e) => { e.muted = true; await e.play(); await new Promise(r => setTimeout(r, 600)); return e.currentTime > .2 }).catch(e => e.message) === true)
    await stop()
  }
  await check(dst, 4321, 'bản sao mới', () => true)

  /* ---------- bản sao kiểu cũ ---------- */
  wipe(); psql(readFileSync(accounts)); const dst2 = await bucket('cu'), r8 = await script('restore', dst2, [cu, '--apply'])
  ok('bản sao cũ: tạo lại ảnh từ tệp gốc, video dùng khung trống', r8.code === 0 && r8.out.includes('tạo lại 9 ảnh từ tệp gốc, 2 video dùng khung trống'), r8.all)
  const a = await (await aws.fetch(`${base.S3_ENDPOINT}/${dst2}/${couple}/${ids[2]}/hi.webp`)).arrayBuffer(); ok('ảnh tạo lại giống hệt lúc tải lên, kể cả ảnh xoay', Buffer.from(a).equals(readFileSync(join(sao, 'tep', couple, ids[2], 'hi.webp'))))
  await check(dst2, 4322, 'bản sao cũ', () => true, true)
  await browser.close()
}
catch (e) { bad++; console.error(e) }
finally { await clean() }
console.log(bad ? `${bad} mục hỏng` : 'Tất cả đạt'); process.exitCode = bad ? 1 : 0
