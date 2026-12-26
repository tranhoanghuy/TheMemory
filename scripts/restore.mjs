// Khôi phục từ bản sao lưu vào một nơi TRỐNG. Mặc định chỉ chạy thử: đọc và đối chiếu mọi tệp, không ghi gì.
//   npm run restore -- /duong/dan                 chạy thử, báo sẽ nạp gì và thiếu gì
//   npm run restore -- /duong/dan --apply         khôi phục thật
//   npm run restore -- /duong/dan --continue      làm nốt lần khôi phục trước bị đứt giữa chừng
//   thêm --skip-bad để bỏ qua những tấm có tệp gốc thiếu hoặc hỏng, --data <tệp.json> để chọn bản dữ liệu cũ hơn
import { createHash } from 'node:crypto'
import { readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import sharp from 'sharp'
import { displays, filmStrip, openImage } from '../server/lib/display.mjs'
import { LEDGER, TABLES, db, displayKeys, hashFile, originalOf, pool, readJson, recordingOf, s3, sendFile, sizeOf, where } from './store.mjs'

/** Dừng hẳn bằng cách ném lỗi. Không gọi process.exit(): trên Windows, Node có thể sập nếu còn kết nối đang đóng, làm sai mã thoát. */
class Stop extends Error { constructor(text, code) { super(text); this.code = code } }
const stop = (text, code = 1) => { throw new Stop(text, code) }
let writing = false
process.on('uncaughtException', (err) => {
  const planned = err instanceof Stop
  if (planned && !err.code) console.log(err.message)
  else console.error(planned ? err.message : err)
  if (!planned && writing) console.error('Bị lỗi khi đang ghi nên chưa khôi phục xong. Xem lại mạng và kho, rồi chạy lại với --continue.')
  process.exitCode = planned ? err.code : 1
})
let args
try { args = parseArgs({ allowPositionals: true, options: { 'apply': { type: 'boolean' }, 'continue': { type: 'boolean' }, 'skip-bad': { type: 'boolean' }, 'data': { type: 'string' } } }) }
catch (err) { stop(err.message, 2) }
const root = args.positionals[0], again = !!args.values.continue, write = again || !!args.values.apply
if (!root || args.positionals.length > 1) stop('Thiếu thư mục bản sao. Ví dụ: npm run restore -- /media/o-cung/ky-niem', 2)
const at = key => join(root, 'tep', key), MARK = 'khoi-phuc-dang-do.json'

/* ---------- đọc bản sao ---------- */
const dumps = (await readdir(join(root, 'du-lieu')).catch(() => [])).filter(f => f.endsWith('.json')).sort()
const file = args.values.data ?? (dumps.length ? join(root, 'du-lieu', dumps.at(-1)) : stop(`Không thấy tệp dữ liệu nào trong ${join(root, 'du-lieu')}.`))
const raw = await readFile(file).catch(err => stop(`Không đọc được ${file}: ${err.message}`)), stamp = createHash('sha256').update(raw).digest('hex')
let old
try { old = JSON.parse(raw) } catch { stop(`${file} không phải JSON hợp lệ. Chọn bản khác bằng --data.`) }
if (!old?.couples || !old.members || !old.memories) stop(`${file} không phải bản sao của web này.`)
console.log(`Bản sao: ${file}\nĐích:    ${where}\n`)

/** Chỉ nạp thứ dùng được, và bỏ mọi dòng con trỏ tới thứ không nạp */
function choose(broken = new Set()) {
  const d = Object.fromEntries(Object.keys(TABLES).map(t => [t, old[t] ?? []])), has = (l, k = 'id') => { const s = new Set(l.map(r => r[k])); return id => s.has(id) }
  const ready = m => m.status === 'ready', out = {}
  out.couples = d.couples
  const couple = has(out.couples); out.members = d.members.filter(r => couple(r.couple_id))
  out.plans = d.plans.filter(r => couple(r.couple_id))
  const member = has(out.members, 'user_id'); out.rolls = d.rolls.filter(r => couple(r.couple_id))
  const roll = has(out.rolls)
  // find_text do database tự sinh
  out.memories = d.memories.filter(m => ready(m) && !m.purging_at && couple(m.couple_id) && !broken.has(m.id)).map(({ find_text: _, ...m }) => m.roll_id && !roll(m.roll_id) ? { ...m, roll_id: null, waiting: false } : m)
  const memory = has(out.memories); out.reel_items = d.reel_items.filter(r => memory(r.memory_id))
  const used = has(out.reel_items, 'reel_id'), had = has(d.reel_items, 'reel_id')
  out.reels = d.reels.filter(r => couple(r.couple_id) && (used(r.id) || !had(r.id))).map(r => r.cover && !memory(r.cover) ? { ...r, cover: null } : r) // cuộn chỉ còn toàn tấm bị bỏ thì thôi
  const reel = has(out.reels); out.reel_items = out.reel_items.filter(r => reel(r.reel_id))
  out.notes = d.notes.filter(r => memory(r.memory_id) && member(r.author))
  out.letters = d.letters.filter(l => l.sealed_at && couple(l.couple_id) && !broken.has(l.id))
  out.comments = d.comments.filter(r => memory(r.memory_id) && member(r.author))
  out.marks = d.marks.filter(r => memory(r.memory_id) && member(r.author))
  out.trip_picks = d.trip_picks.filter(r => memory(r.memory_id) && member(r.author))
  const letter = has(out.letters)
  // Bản sao trước khi có letter_views: theo đúng quy tắc của migration, coi như người viết đã mở
  out.letter_views = (old.letter_views ?? d.letters.filter(l => l.opened_at).map(l => ({ letter_id: l.id, user_id: l.author, opened_at: l.opened_at }))).filter(r => letter(r.letter_id) && member(r.user_id))
  out.letter_drafts = d.letter_drafts.filter(r => member(r.author))
  out.roll_views = d.roll_views.filter(r => roll(r.roll_id))
  const left = {
    'tấm đang tải dở': d.memories.filter(m => !ready(m)).length, 'tấm đang xóa hẳn': d.memories.filter(m => ready(m) && m.purging_at).length, 'thư chưa niêm phong': d.letters.filter(l => !l.sealed_at).length,
    'tấm hoặc thư có tệp hỏng': broken.size, 'ghi chú của tấm không nạp': d.notes.length - out.notes.length, 'bình luận và dấu của tấm không nạp': d.comments.length + d.marks.length - out.comments.length - out.marks.length, 'chỗ trong cuộn của tấm không nạp': d.reel_items.length - out.reel_items.length, 'cuộn chỉ còn tấm không nạp': d.reels.length - out.reels.length,
  }
  return { out, left: Object.entries(left).filter(e => e[1]) }
}
let { out, left } = choose()

/* ---------- đối chiếu tệp: sau sự cố không còn database để chạy --verify, nên phải tự đọc lại hết ---------- */
const ledger = await readJson(join(root, LEDGER)).catch((err) => { if (err.code !== 'ENOENT') console.error(`${LEDGER} không đọc được, sẽ tạo lại mọi bản hiển thị.`); return {} })
const broken = new Map()
await pool([...out.memories.map(m => ({ id: m.id, ...originalOf(m) })), ...out.letters.filter(l => l.bytes).map(l => ({ id: l.id, ...recordingOf(l) }))], async (f) => {
  const size = await sizeOf(at(f.key)), sha = f.sha ?? ledger[f.key]?.sha256
  const why = size < 0 ? 'thiếu' : size !== f.bytes ? 'sai dung lượng' : sha && await hashFile(at(f.key)) !== sha ? 'hỏng, sai mã băm' : null
  if (why) broken.set(f.id, `${f.name} (${f.key}): ${why}`)
})
if (broken.size && args.values['skip-bad']) ({ out, left } = choose(new Set(broken.keys())))
const redo = new Set()
await pool(out.memories.filter(m => !broken.has(m.id)), async (m) => {
  for (const key of displayKeys(m)) if (!ledger[key] || await sizeOf(at(key)) !== ledger[key].bytes || await hashFile(at(key)) !== ledger[key].sha256) return void redo.add(m.id)
})

/* ---------- báo cáo ---------- */
const NAMES = { couples: 'kho', members: 'người', memories: 'ảnh và video', reels: 'cuộn', notes: 'ghi chú', comments: 'bình luận', marks: 'dấu bút sáp', plans: 'chuyến đã lên lịch', letters: 'thư', letter_drafts: 'thư nháp', rolls: 'cuộn chờ tráng' }
console.log(`${write ? 'Nạp' : 'Sẽ nạp'}: ${Object.entries(NAMES).map(([t, n]) => `${out[t].length} ${n}`).join(', ')}.`)
if (left.length) console.log(`Không nạp: ${left.map(([k, n]) => `${n} ${k}`).join(', ')}.`)
const films = out.memories.filter(m => redo.has(m.id) && m.kind === 'video').length
if (redo.size) console.log(`Thiếu bản hiển thị của ${redo.size} tấm: tạo lại ${redo.size - films} ảnh từ tệp gốc${films ? `, ${films} video dùng khung trống (vẫn phát được)` : ''}.`)
const late = out.memories.filter(m => m.deleted_at && Date.parse(m.deleted_at) < Date.now() - 30 * 864e5).length
if (late) console.log(`${late} tấm nằm trong thùng rác quá 30 ngày: web sẽ xóa hẳn chúng khoảng một phút sau khi bật. Muốn giữ thì khôi phục từ thùng rác ngay, hoặc giữ kỹ bản sao này.`)
console.log('Link chia sẻ và lời mời không có trong bản sao, phải tạo lại.')
if (broken.size) {
  console.error(`\n${broken.size} tệp gốc có vấn đề:\n${[...broken.values()].join('\n')}`)
  if (!args.values['skip-bad']) stop('\nChưa ghi gì. Tìm bản sao khác cho các tệp này, hoặc thêm --skip-bad để khôi phục phần còn lại.')
}

/* ---------- đích phải sẵn sàng ---------- */
const people = [...new Set([...out.members.map(m => m.user_id), ...out.rolls.flatMap(r => [r.author, r.opened_by]), ...out.roll_views.map(r => r.user_id)].filter(Boolean))], absent = []
for (const id of people) {
  const { error } = await db.auth.admin.getUserById(id)
  if (error?.status === 404) absent.push(`${id} (${out.members.find(m => m.user_id === id)?.name ?? 'không rõ tên'})`)
  else if (error) stop(`Không hỏi được danh sách tài khoản: ${error.message}`)
}
/** Mã các dòng đang có ở đích. all: đọc hết, không thì chỉ đếm. */
async function existing(name, key, all) {
  if (!all) { const { count, error } = await db.from(name).select('*', { count: 'exact', head: true }); if (error) stop(`Không đọc được bảng ${name}. Đích cần chạy đủ migration trước (npx supabase db push). ${error.message}`); return count }
  const got = []
  for (let from = 0; ; from += 1000) {
    let q = db.from(name).select(key.join()); for (const k of key) q = q.order(k)
    const { data, error } = await q.range(from, from + 999)
    if (error) stop(`Không đọc được bảng ${name}: ${error.message}`)
    got.push(...data.map(r => key.map(k => r[k]).join())); if (data.length < 1000) return got
  }
}
const plain = s => s.replaceAll('&amp;', '&').replaceAll('&lt;', '<').replaceAll('&gt;', '>')
async function stored(all) {
  const got = new Map()
  for (let token = ''; ;) {
    const r = await s3('GET', '', { q: { 'list-type': '2', 'max-keys': all ? '1000' : '2', ...(token ? { 'continuation-token': token } : {}) } })
    if (!r) stop('Bucket đích chưa có. Tạo bucket trước rồi chạy lại.')
    const xml = await r.text()
    for (const [, c] of xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)) got.set(plain(/<Key>([^<]*)/.exec(c)[1]), Number(/<Size>(\d+)/.exec(c)[1]))
    token = plain(/<NextContinuationToken>([^<]*)/.exec(xml)?.[1] ?? '')
    if (!all || !token) return got
  }
}
const mark = await s3('GET', MARK).then(r => r?.json() ?? null), others = ['invites', 'shares', 'share_items']
let have = new Map()
if (again) {
  if (!mark) stop('Không có lần khôi phục nào đang dở ở đích này. Bắt đầu bằng --apply.')
  if (mark.data !== stamp) stop(`Lần khôi phục đang dở dùng bản dữ liệu khác (${mark.file}). Chọn đúng bản đó bằng --data.`)
  have = await stored(true); have.delete(MARK)
  const keys = new Set([...out.memories.flatMap(m => [originalOf(m).key, ...displayKeys(m)]), ...out.letters.filter(l => l.bytes).map(l => recordingOf(l).key)]), strange = [...have.keys()].filter(k => !keys.has(k))
  if (strange.length) stop(`Kho đích có ${strange.length} tệp không thuộc bản sao này, ví dụ ${strange[0]}. Dừng lại để không lẫn dữ liệu.`)
  for (const [t, key] of Object.entries(TABLES)) {
    const mine = new Set(out[t].map(r => key.map(k => r[k]).join())), odd = (await existing(t, key, true)).filter(k => !mine.has(k))
    if (odd.length) stop(`Bảng ${t} ở đích có ${odd.length} dòng không thuộc bản sao này. Có thể web đã được dùng trong lúc khôi phục dở. Dừng lại để không lẫn dữ liệu.`)
  }
  for (const t of others) if (await existing(t, ['id'])) stop(`Bảng ${t} ở đích đã có dữ liệu mới. Dừng lại để không lẫn dữ liệu.`)
}
else {
  const full = []
  for (const t of [...Object.keys(TABLES), ...others]) { const n = await existing(t, TABLES[t] ?? ['id']); if (n) full.push(`${t}: ${n} dòng`) }
  const n = (await stored(false)).size
  if (mark) stop(`Đích đang có một lần khôi phục dở từ ${mark.file}. Làm nốt bằng --continue.`)
  if (n) full.push('bucket đã có tệp')
  if (full.length) stop(`Đích không trống (${full.join(', ')}). Lệnh này không ghi đè; hãy dùng database và bucket mới.`)
}
if (absent.length) stop(`Đích thiếu ${absent.length} tài khoản:\n${absent.join('\n')}\nNạp tệp tài khoản trước, xem README phần Khôi phục.`)
if (!write) stop(`\nChạy thử xong, chưa ghi gì. Đích đang trống và đủ ${people.length} tài khoản. Thêm --apply để khôi phục thật.`, 0)

/* ---------- ghi: tệp trước, dữ liệu sau, để web không bao giờ thấy tấm chưa có ảnh ---------- */
if (!again) await s3('PUT', MARK, { body: JSON.stringify({ data: stamp, file, started: new Date().toISOString() }), headers: { 'content-type': 'application/json' } })
writing = true
const webp = { 'content-type': 'image/webp', 'cache-control': 'private, max-age=31536000, immutable' }, total = out.memories.length + out.letters.filter(l => l.bytes).length
let done = 0
const step = () => { if (++done % 100 === 0 || done === total) console.log(`Đã chép tệp của ${done}/${total} mục`) }
/** Tạo lại bản hiển thị đúng như lúc tải lên */
async function redraw(m) {
  if (m.kind !== 'video') return displays(await openImage(await readFile(at(originalOf(m).key)), m.mime))
  const strip = await filmStrip([], m.width > m.height ? { width: 9, height: 16 } : undefined) // phim nằm ngang nghĩa là video quay dọc
  return displays(sharp(strip).resize(m.width, m.height, { fit: 'fill' }))
}
await pool(out.memories, async (m) => {
  const f = originalOf(m), [sm, hi] = displayKeys(m)
  if (have.get(f.key) !== f.bytes) await sendFile(f.key, at(f.key), f.bytes)
  if (redo.has(m.id)) {
    if (!have.has(sm) || !have.has(hi)) { const pic = await redraw(m); await s3('PUT', sm, { body: pic.sm, headers: webp }); await s3('PUT', hi, { body: pic.hi, headers: webp }) }
  }
  else for (const key of [sm, hi]) if (have.get(key) !== ledger[key].bytes) await s3('PUT', key, { body: await readFile(at(key)), headers: webp })
  step()
})
await pool(out.letters.filter(l => l.bytes), async (l) => { const f = recordingOf(l); if (have.get(f.key) !== f.bytes) await sendFile(f.key, at(f.key), f.bytes); step() })
for (const [t, key] of Object.entries(TABLES)) {
  for (let i = 0; i < out[t].length; i += 500) {
    const { error } = await db.from(t).upsert(out[t].slice(i, i + 500), { onConflict: key.join(), ignoreDuplicates: true, defaultToNull: false })
    if (error) stop(`Nạp bảng ${t} bị lỗi: ${error.message}\nSửa xong thì chạy lại với --continue.`)
  }
  const n = await existing(t, key)
  if (n !== out[t].length) stop(`Bảng ${t} có ${n} dòng, đáng ra ${out[t].length}. Chưa coi là xong; xem lại rồi chạy --continue.`)
}
await s3('DELETE', MARK)
console.log(`\nKhôi phục xong ${total} mục có tệp và đủ dữ liệu. Bật web rồi đăng nhập bằng mật khẩu cũ để xem thử.`)
