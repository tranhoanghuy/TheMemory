// Kiểm tra máy chủ với dữ liệu thật trên máy. Chạy: npm run local, build, start với .env.local rồi: npm run test:api
import { createHash, randomBytes } from 'node:crypto'
import sharp from 'sharp'

const U = process.env.URL ?? 'http://localhost:4311'
let bad = 0
const ok = (n, p, x = '') => { if (!p) bad++; console.log(`${p ? 'ĐẠT ' : 'HỎNG'} ${n} ${p ? '' : JSON.stringify(x)}`) }
class Client {
  jar = new Map()
  async req(method, path, body, headers = {}) {
    const r = await fetch(U + path, { method, body: body && JSON.stringify(body), headers: { ...(body ? { 'content-type': 'application/json' } : {}), cookie: [...this.jar].map(([k, v]) => `${k}=${v}`).join('; '), ...headers } })
    for (const c of r.headers.getSetCookie()) { const [kv] = c.split(';'), i = kv.indexOf('='); kv.slice(i + 1) ? this.jar.set(kv.slice(0, i), kv.slice(i + 1)) : this.jar.delete(kv.slice(0, i)) }
    const t = await r.text(); let data; try { data = JSON.parse(t) } catch { data = t }
    return { status: r.status, data, code: data?.data?.code, headers: r.headers }
  }
  get(p) { return this.req('GET', p) } post(p, b = {}) { return this.req('POST', p, b) }
  async upload(buf, { name = 'a.jpg', key = randomBytes(8).toString('hex'), stopAfter } = {}) {
    const t = await this.post('/api/uploads', { name, size: buf.length, key })
    if (t.status !== 200 || t.data.duplicateOf) return t
    const { id, partSize, done } = t.data, n = Math.ceil(buf.length / partSize), todo = Array.from({ length: n }, (_, i) => i + 1).filter(i => !done.includes(i)).slice(0, stopAfter)
    if (todo.length) {
      const { data } = await this.post(`/api/uploads/${id}/parts`, { parts: todo })
      for (const [i, u] of data.urls.entries()) { const r = await fetch(u, { method: 'PUT', body: buf.subarray((todo[i] - 1) * partSize, todo[i] * partSize) }); if (!r.ok) throw new Error(`PUT ${r.status} ${await r.text()}`) }
    }
    return stopAfter ? { id, key, done, sent: todo.length } : { ...await this.post(`/api/uploads/${id}/complete`), id, resumed: done.length }
  }
}
let seed = Date.now() % 1e6
/** Ảnh JPEG khác nhau, có ngày chụp và GPS */
export async function photo(date, gps, w = 900, h = 600) {
  const dms = (v) => { const a = Math.abs(v), d = Math.floor(a), m = Math.floor((a - d) * 60); return `${d}/1 ${m}/1 ${Math.round(((a - d) * 60 - m) * 6000)}/100` }
  const hue = seed++ % 360
  return sharp({ create: { width: w, height: h, channels: 3, background: `hsl(${hue},50%,50%)` } })
    .composite([{ input: Buffer.from(`<svg width="${w}" height="${h}"><circle cx="${seed % w}" cy="${h / 2}" r="${h / 4}" fill="#fff"/><text x="20" y="80" font-size="60">${seed}</text></svg>`) }])
    .withExif({ ...(date ? { IFD2: { DateTimeOriginal: date } } : {}), ...(gps ? { IFD3: { GPSLatitudeRef: gps[0] < 0 ? 'S' : 'N', GPSLatitude: dms(gps[0]), GPSLongitudeRef: gps[1] < 0 ? 'W' : 'E', GPSLongitude: dms(gps[1]) } } : {}) }).jpeg().toBuffer()
}
const HUE = [16.4637, 107.5909], DALAT = [11.9404, 108.4583]
const mail = () => `t${randomBytes(6).toString('hex')}@example.com`

const a = new Client(), b = new Client(), x = new Client()
ok('chưa đăng nhập thì bị chặn', (await a.get('/api/reels')).status === 401)
ok('tạo tài khoản', (await a.post('/api/auth/signup', { email: mail(), password: 'mot-mat-khau', name: 'An' })).status === 200)
const me = await a.get('/api/me'); ok('có tên và chỗ', me.data.slot === 0 && me.data.people[0].name === 'An', me.data)
ok('kho trống', (await a.get('/api/reels/view')).data.reel === null)

const p1 = await photo('2024:03:14 08:10:00', HUE), u1 = await a.upload(p1)
ok('tải ảnh lên', u1.status === 200, u1); const m1 = u1.data.memory
ok('đọc ngày chụp và nơi chốn', m1?.date === '2024-03-14T08:10:00' && m1?.place === 'Huế', m1)
const sm = Buffer.from(await (await fetch(m1.sm)).arrayBuffer()), sharpMeta = await sharp(sm).metadata()
ok('bản hiển thị không còn EXIF, GPS', sharpMeta.width === 640 && !sharpMeta.exif, sharpMeta)
const cors = await fetch(m1.hi, { headers: { origin: U } }); ok('kho ảnh cho phép kính lúp đọc (CORS)', !!cors.headers.get('access-control-allow-origin'))
ok('link ảnh giữ nguyên để cache', (await a.get(`/api/memories/${m1.id}`)).data.sm === m1.sm)
ok('ảnh trùng thì bỏ qua', (await a.upload(p1)).data.duplicateOf === m1.id)
ok('ảnh trùng biết trước nhờ mã băm', (await a.post('/api/uploads', { name: 'a', size: p1.length, key: 'abcdefgh1', sha256: createHash('sha256').update(p1).digest('hex') })).data.duplicateOf === m1.id)

const u2 = await a.upload(await photo('2024:03:15 19:00:00', HUE)), u3 = await a.upload(await photo('2024:03:15 19:30:00', DALAT)), u4 = await a.upload(await photo('2023:12:20 09:00:00', DALAT)), u5 = await a.upload(await photo(null, null))
ok('cùng chuyến vào một cuộn', u2.data.reelId === u1.data.reelId)
ok('cách xa 100km thì tách cuộn', u3.data.reelId !== u1.data.reelId)
ok('khác dịp thì tách cuộn', new Set([u1, u3, u4, u5].map(u => u.data.reelId)).size === 4)
ok('ảnh thiếu ngày vẫn có chỗ', u5.data.memory.date === null)
const set = await a.req('PATCH', `/api/memories/${u5.id}`, { date: '2024-03-14T20:00', place: 'Cầu Trường Tiền' }); ok('sửa ngày và nơi chốn', set.data.place === 'Cầu Trường Tiền' && set.data.date.startsWith('2024-03-14'), set)
ok('có ngày thì chuyển đúng cuộn', (await a.get(`/api/reels/view?id=${u1.data.reelId}`)).data.items.some(i => i.id === u5.id))

const big = await sharp(randomBytes(2600 * 2000 * 3), { raw: { width: 2600, height: 2000, channels: 3 } }).jpeg({ quality: 95 }).toBuffer()
const half = await a.upload(big, { key: 'resume-key', stopAfter: 1 }); ok('ảnh lớn chia nhiều phần', half.sent === 1 && big.length > 5242880, big.length)
ok('chưa đủ phần thì không cho ghép', (await a.post(`/api/uploads/${half.id}/complete`)).code === 'incomplete')
const rest = await a.upload(big, { key: 'resume-key' }); ok('tải tiếp từ chỗ dở', rest.status === 200 && rest.id === half.id && rest.resumed === 1, rest)
ok('tệp giả ảnh bị từ chối', (await a.upload(Buffer.from('<html>không phải ảnh</html>'))).code === 'bad_type')
ok('ảnh hỏng bị từ chối', (await a.upload(Buffer.concat([p1.subarray(0, 300), Buffer.from('rác')]))).code === 'bad_image')
ok('quá 500MB bị từ chối', (await a.post('/api/uploads', { name: 'x', size: 501 * 1024 * 1024, key: 'abcdefgh2' })).status === 413)

const { token } = (await a.post('/api/invite')).data
ok('xem ai mời', (await b.get(`/api/invite?token=${token}`)).data.from === 'An')
ok('người ấy vào bằng lời mời', (await b.post('/api/auth/signup', { email: mail(), password: 'mot-mat-khau', name: 'Bình', invite: token })).status === 200)
ok('hai người chung một kho', (await b.get('/api/reels')).data.length === (await a.get('/api/reels')).data.length)
ok('lời mời chỉ dùng một lần', (await x.post('/api/auth/signup', { email: mail(), password: 'mot-mat-khau', name: 'Lạ', invite: token })).code === 'bad_invite')
ok('đủ hai người thì thôi mời', (await a.post('/api/invite')).code === 'full')
await a.req('PUT', `/api/memories/${m1.id}/note`, { text: 'Quên mang ô.' }); const n = await b.req('PUT', `/api/memories/${m1.id}/note`, { text: 'Mà vui.' })
ok('ghi chú của hai người', n.data.notes?.map(v => v.text).join('|') === 'Quên mang ô.|Mà vui.', n.data)

await x.post('/api/auth/signup', { email: mail(), password: 'mot-mat-khau', name: 'Lạ' })
ok('người ngoài không xem được', (await x.get(`/api/memories/${m1.id}`)).status === 404 && (await x.get(`/api/reels/view?id=${u1.data.reelId}`)).status === 404)
ok('người ngoài không sửa, không ghi chú', (await x.req('PATCH', `/api/memories/${m1.id}`, { place: 'hack' })).status === 404 && (await x.req('PUT', `/api/memories/${m1.id}/note`, { text: 'hack' })).status === 404)
ok('người ngoài không đụng lượt tải', (await x.post(`/api/uploads/${m1.id}/complete`)).status === 404)
ok('trang lạ gửi hộ bị chặn', (await a.req('POST', '/api/invite', {}, { origin: 'https://evil.example' })).code === 'bad_origin')
// Đánh thẳng vào Supabase bằng khóa công khai và phiên của người lạ
const env = process.env
const raw = decodeURIComponent([...x.jar].filter(([k]) => /auth-token([.][0-9]+)?$/.test(k)).sort().map(([, v]) => v).join('')).replace(/^base64-/, ''), jwt = JSON.parse(Buffer.from(raw, 'base64url')).access_token
const rest_ = (p, o = {}) => fetch(`${env.SUPABASE_URL}/rest/v1/${p}`, { ...o, headers: { 'apikey': env.SUPABASE_ANON_KEY, 'authorization': `Bearer ${jwt}`, 'content-type': 'application/json', 'prefer': 'return=representation', ...o.headers } })
ok('RLS: người lạ đọc ra rỗng', (await (await rest_('memories?select=id')).json()).length === 0 && (await (await rest_('notes?select=body')).json()).length === 0)
ok('RLS: không đọc được lời mời', !(await rest_('invites?select=*')).ok)
ok('RLS: không tự thêm mình vào nhóm', !(await rest_('members', { method: 'POST', body: JSON.stringify({ user_id: me.data.id, couple_id: m1.id, slot: 1, name: 'x' }) })).ok)
ok('RLS: không gọi được hàm nội bộ', !(await rest_('rpc/file_into_reel', { method: 'POST', body: JSON.stringify({ m_id: m1.id }) })).ok)

await a.req('PATCH', `/api/memories/${u4.id}`, { deleted: true }); ok('xóa thì biến mất', !(await a.get('/api/reels')).data.some(r => r.id === u4.data.reelId))
await a.req('PATCH', `/api/memories/${u4.id}`, { deleted: false }); ok('hoàn tác thì trở lại', (await a.get('/api/reels')).data.some(r => r.id === u4.data.reelId))

// Chuyến đi dài: 3 ngày, 75 tấm, có loạt chụp liên tiếp
const trip = []; for (let d = 1; d <= 3; d++) for (let i = 0; i < 25; i++) trip.push(`2025:06:0${d} ${String(7 + Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}:${i < 0 ? '' : '0' + (i % 10)}`)
let tr; for (let i = 0; i < trip.length; i += 5) tr = (await Promise.all(trip.slice(i, i + 5).map(async t => a.upload(await photo(t, HUE, 300, 200))))).at(-1)
const all = (await a.get(`/api/reels/view?id=${tr.data.reelId}`)).data, small = (await a.get(`/api/reels/view?id=${tr.data.reelId}&size=20`)).data
ok('75 tấm tải song song vẫn một cuộn', all.reel.total === 75 && all.days.length === 3, [all.reel, all.days])
ok('cả chuyến chỉ bày tấm tiêu biểu', all.picked && all.items.length === 60 && small.items.length === 20, [all.items.length, small.items.length])
ok('tấm tiêu biểu rải đủ các ngày', new Set(small.items.map(i => i.date.slice(0, 10))).size === 3)
const told = all.items.find(i => !small.items.some(s => s.id === i.id)); await a.req('PUT', `/api/memories/${told.id}/note`, { text: 'Nhớ tấm này.' })
ok('tấm có ghi chú luôn được bày', (await a.get(`/api/reels/view?id=${tr.data.reelId}&size=20`)).data.items.some(i => i.id === told.id))
const d2 = (await a.get(`/api/reels/view?id=${tr.data.reelId}&day=2025-06-02&size=20&from=20`)).data; ok('bày riêng một ngày, chia lượt', d2.total === 25 && d2.items.length === 5 && d2.items.every(i => i.date.startsWith('2025-06-02')), d2.items.length)
await a.req('PATCH', `/api/reels/${u1.data.reelId}`, { title: 'Huế, tháng Ba', pinned: true }); const s1 = (await a.get('/api/reels/view')).data; ok('ghim và đổi tên cuộn', s1.reason === 'pinned' && s1.reel.title === 'Huế, tháng Ba')
await a.req('PATCH', `/api/reels/${u1.data.reelId}`, { pinned: false }); ok('gợi ý ngày này năm xưa', (await a.get('/api/reels/view?today=2026-06-02')).data.reason === 'this_day')
// Ảnh của một chuyến lên lộn xộn: ngày 1, ngày 4, rồi mới tới ngày 2 và 3
const mixed = []; for (const d of ['01', '04', '02', '03']) mixed.push((await a.upload(await photo(`2022:08:${d} 10:00:00`, HUE, 300, 200))).data)
const whole = (await a.get('/api/reels')).data.filter(r => r.first?.startsWith('2022-08')); ok('chuyến lên lộn xộn vẫn gộp thành một cuộn', whole.length === 1 && whole[0].total === 4, whole.map(r => r.total))
// Kho phim
const find = async (q, c = a) => (await c.get(`/api/memories?q=${encodeURIComponent(q)}`)).data
ok('tìm không dấu', (await find('hue quen mang o')).items[0]?.id === m1.id && (await find('truong tien')).total === 1)
ok('tìm theo tháng, số khớp trọn', (await find('thang 8 2022')).total === 4 && (await find('tháng 1 2022')).total === 0)
ok('ký tự lạ không làm hỏng tìm kiếm', (await find('%_(*[')).total === 0)
await a.req('PATCH', `/api/memories/${m1.id}`, { favorite: true }); const sift = async (f, c = a) => (await c.get(`/api/memories?${f}`)).data
ok('lọc kết hợp', (await sift('thich=1')).total === 1 && (await sift('thich=1&nam=2022')).total === 0 && (await sift('nam=2022')).total === 4 && (await sift('loai=video')).total === 0 && (await sift('ai=1')).total === 0 && (await sift('trong=1&nam=2024')).items.every(m => !m.notes.length))
ok('người lạ lọc ra rỗng', (await sift('nam=2024', x)).total === 0)
ok('người lạ tìm ra rỗng', (await find('hue', x)).total === 0)
const ids = mixed.map(v => v.memory.id), bulk = (b, c = a) => c.post('/api/memories/bulk', b)
ok('người lạ không sửa hàng loạt được', (await bulk({ do: 'delete', ids }, x)).data.count === 0 && [404, 409].includes((await bulk({ do: 'move', ids, reel: whole[0].id }, x)).status))
ok('sửa nơi chụp nhiều tấm', (await bulk({ do: 'place', ids, place: 'Lăng Cô' })).data.count === 4 && (await find('lang co')).total === 4)
const to = (await bulk({ do: 'move', ids: ids.slice(0, 2), title: 'Hai ngày đầu' })).data.reelId, rs = (await a.get('/api/reels')).data
ok('chuyển sang cuộn mới', rs.find(r => r.id === to)?.total === 2 && rs.find(r => r.id === whole[0].id)?.total === 2)
{
  const view = async () => JSON.stringify([(await a.get('/api/reels')).data.map(r => [r.id, r.title, r.pinned, r.total]).sort(), (await sift('nam=2022')).items.map(m => [m.id, m.date, m.place])])
  const old = await view(), all = (await sift('nam=2022')).items.map(m => m.id), undo = async r => (await bulk({ do: 'back', was: r.data.was })).data
  const m = await bulk({ do: 'move', ids: all, title: 'Gộp hết' }); ok('chuyển hết thì cuộn cũ mất', !(await a.get('/api/reels')).data.some(r => r.id === to)); await undo(m); ok('hoàn tác dựng lại đúng cuộn cũ', await view() === old, [old, await view()])
  const pl = await bulk({ do: 'place', ids: all, place: 'Chỗ khác' }); await undo(pl); ok('hoàn tác nơi chụp', await view() === old)
  const d = await bulk({ do: 'date', ids: all, date: '2021-02-03' }), moved = (await sift('nam=2021')).items; ok('sửa ngày nhiều tấm, giữ giờ', moved.length === all.length && moved.every(v => v.date === '2021-02-03T10:00:00'), [all.length, moved.map(v => v.date), JSON.parse(old)[1]]); await undo(d); ok('hoàn tác ngày', await view() === old)
  const steal = await bulk({ do: 'back', was: { ...pl.data.was, items: pl.data.was.items.map(v => ({ ...v, place: 'hack' })) } }, x); ok('người lạ không mượn hoàn tác để sửa được', (steal.status !== 200 || steal.data.count === 0) && await view() === old, steal)
  ok('ngày sai thì từ chối', (await bulk({ do: 'date', ids: all, date: '2021-02-30' })).status === 422)
}
await a.upload(await photo('2022:08:02 12:00:00', HUE, 300, 200)); ok('máy không tự gộp cuộn đã xếp tay', (await a.get('/api/reels')).data.filter(r => r.first?.startsWith('2022-08')).length === 2)
{
  // Cuộn phim chờ tráng
  const up = []; for (let i = 0; i < 3; i++) up.push((await a.upload(await photo(`2019:05:01 10:0${i}:00`, HUE))).data.memory.id)
  const gone = async c => (await c.get('/api/memories?nam=2019')).data.total === 0 && !(await c.get('/api/reels')).data.some(r => r.first?.startsWith('2019')) && (await c.get(`/api/memories/${up[0]}`)).status === 404 && (await c.get(`/api/memories/${up[0]}/original`)).status === 404
  ok('người lạ không cất được tấm của người khác', (await x.post('/api/rolls', { ids: up })).status === 409)
  ok('cất cuộn chờ tráng', (await a.post('/api/rolls', { ids: up })).status === 200)
  const r = (await b.get('/api/rolls')).data[0]; ok('người kia chỉ thấy số tấm và ngày mở', r?.total === 3 && r.ready === false && r.openedBy === null && Object.keys(r).sort().join() === 'by,day,early,id,openedBy,ready,total', r)
  ok('đang chờ thì cả hai không thấy ở đâu', await gone(a) && await gone(b))
  ok('đang chờ thì không sửa, không chia sẻ, không ghi chú', (await a.req('PATCH', `/api/memories/${up[0]}`, { favorite: true })).status === 404 && (await a.post('/api/shares', { ids: up, title: 'x', days: 1 })).status === 409 && (await a.req('PUT', `/api/memories/${up[0]}/note`, { text: 'x' })).status >= 400)
  ok('bản tải về vẫn có đủ', (await a.get('/api/export')).data.years.find(y => y.year === 2019)?.total === 3 && (await a.get('/api/export/2019')).headers.get('content-length') > 3000)
  ok('người lạ không thấy, không mở được cuộn', (await x.get('/api/rolls')).data.length === 0 && (await x.post(`/api/rolls/${r.id}/open`)).status === 404 && await gone(b))
  ok('mở sớm được', !!(await b.post(`/api/rolls/${r.id}/open`)).data.reelId && (await b.get('/api/rolls')).data.length === 0)
  const mine = (await a.get('/api/rolls')).data[0]; ok('người còn lại vẫn có lần mở của mình', mine?.openedBy === 1 && mine.early === true && (await a.get('/api/memories?nam=2019')).data.total === 3, mine)
  await a.post(`/api/rolls/${r.id}/open`); ok('mở rồi thì hết nhắc', (await a.get('/api/rolls')).data.length === 0); ok('không cất lại tấm đã mở', (await a.post('/api/rolls', { ids: up })).status === 409)
}
const orig = await a.req('GET', `/api/memories/${m1.id}/original`); ok('tải đúng ảnh gốc', orig.status === 200)
ok('chưa vào thùng rác thì không xóa hẳn được', (await bulk({ do: 'purge', ids: [ids[0]] })).data.count === 0)
await bulk({ do: 'delete', ids: ids.slice(0, 3) }); ok('thùng rác', (await a.get('/api/memories?trash=1')).data.total === 3)
ok('khôi phục', (await bulk({ do: 'restore', ids: [ids[1]] })).data.count === 1)
const url0 = (await a.get('/api/memories?trash=1')).data.items.find(m => m.id === ids[0]).sm
ok('xóa hẳn cả tệp', (await bulk({ do: 'purge', ids: [ids[0]] })).data.count === 1 && (await fetch(url0)).status === 404)
ok('đăng xuất', (await a.post('/api/auth/logout')).status === 200 && (await a.get('/api/reels')).status === 401)
console.log(bad ? `${bad} mục hỏng` : 'Tất cả đạt'); process.exitCode = bad ? 1 : 0
