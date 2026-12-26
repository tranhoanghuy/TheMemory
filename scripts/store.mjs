// Phần dùng chung của lệnh sao lưu và khôi phục
import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { readFile, rename, stat, writeFile } from 'node:fs/promises'
import { request as http } from 'node:http'
import { request as https } from 'node:https'
import { createClient } from '@supabase/supabase-js'
import { AwsClient } from 'aws4fetch'

const e = process.env
if (process.platform === 'win32' && process.version.startsWith('v24.') && Number(process.versions.node.split('.')[1]) < 16) console.error('Node ' + process.version + ' trên Windows có thể tự tắt giữa chừng khi mở nhiều kết nối. Nên dùng Node từ 24.16. Lỡ bị tắt thì chạy lại: sao lưu sẽ chép tiếp phần còn thiếu, khôi phục thì thêm --continue.')
const missing = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'S3_ENDPOINT', 'S3_REGION', 'S3_BUCKET', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY'].filter(k => !e[k])
if (missing.length) { console.error(`Thiếu cấu hình: ${missing.join(', ')}. Xem .env.example.`); process.exit(2) }
export const db = createClient(e.SUPABASE_URL, e.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } })
const aws = new AwsClient({ accessKeyId: e.S3_ACCESS_KEY_ID, secretAccessKey: e.S3_SECRET_ACCESS_KEY, region: e.S3_REGION, service: 's3', retries: 3 })
const bucket = `${e.S3_ENDPOINT.replace(/\/$/, '')}/${e.S3_BUCKET}`
export const where = `${new URL(e.SUPABASE_URL).host}, bucket ${e.S3_BUCKET} tại ${new URL(e.S3_ENDPOINT).host}`

/** Gọi kho cho tệp nhỏ. 404 trả null. */
export async function s3(method, key = '', { body, headers, q = {} } = {}) {
  const u = new URL(`${bucket}/${key}`); for (const [k, v] of Object.entries(q)) u.searchParams.set(k, v)
  const r = await aws.fetch(u.toString(), { method, body, headers })
  if (r.status === 404) return null
  if (!r.ok) throw new Error(`kho trả ${r.status} ${(/<Code>([^<]*)/.exec(await r.text()) ?? [])[1] ?? ''}`.trim())
  return r
}
/** Đọc, ghi theo dòng. Không dùng fetch: trên Node 22 nó có thể làm sập tiến trình khi ổ đĩa chậm hơn mạng. */
async function stream(method, key, from, headers) {
  const { url } = await aws.sign(`${bucket}/${key}?X-Amz-Expires=3600`, { method, aws: { signQuery: true } })
  return new Promise((ok, no) => {
    const q = (url.startsWith('https:') ? https : http)(url, { method, headers }, (r) => { if (r.statusCode === 200) ok(r); else { r.resume(); no(Object.assign(new Error(r.statusCode === 404 ? 'không có trên kho' : `kho trả ${r.statusCode}`), { status: r.statusCode })) } }).on('error', no)
    if (from) from.on('error', (err) => { q.destroy(); no(err) }).pipe(q)
    else q.end()
  })
}
export const openObject = key => stream('GET', key)
export async function sendFile(key, path, bytes) {
  for (let i = 0; ; i++) {
    try { (await stream('PUT', key, createReadStream(path), { 'content-length': bytes, 'content-type': 'application/octet-stream' })).resume(); return }
    catch (err) { if (i >= 2) throw err; await new Promise(r => setTimeout(r, 1000 * (i + 1))) }
  }
}

export const hashFile = async (p) => { const h = createHash('sha256'); for await (const c of createReadStream(p)) h.update(c); return h.digest('hex') }
export const sizeOf = p => stat(p).then(s => s.size, () => -1)
export const readJson = p => readFile(p, 'utf8').then(JSON.parse)
/** Ghi xong hẳn mới mang tên thật */
export async function saveText(p, text) { await writeFile(`${p}.part`, text); await rename(`${p}.part`, p) }
/** Một việc hỏng thì không bắt đầu việc mới, chờ các việc đang chạy dừng hẳn rồi mới báo lỗi */
export async function pool(list, work, n = 4) {
  const queue = [...list]
  const errors = []
  await Promise.all(Array.from({ length: n }, async () => { for (let x; (x = queue.shift());) await work(x).catch((err) => { queue.length = 0; errors.push(err) }) }))
  if (errors.length) throw errors[0]
}

export const LEDGER = 'hien-thi.json' // sổ dung lượng và mã băm của bản hiển thị và thư ghi âm, video, vì database không giữ
/** Khóa của từng bảng, xếp theo thứ tự nạp: bảng được trỏ tới đứng trước */
export const TABLES = { couples: ['id'], members: ['user_id'], plans: ['id'], rolls: ['id'], memories: ['id'], reels: ['id'], reel_items: ['reel_id', 'memory_id'], notes: ['memory_id', 'author'], comments: ['id'], marks: ['memory_id', 'author'], trip_picks: ['memory_id', 'author'], letters: ['id'], letter_views: ['letter_id', 'user_id'], letter_drafts: ['author'], roll_views: ['roll_id', 'user_id'] }
export const displayKeys = m => ['sm', 'hi'].map(s => `${m.couple_id}/${m.id}/${s}.webp`)
export const originalOf = m => ({ key: `${m.couple_id}/${m.id}/original`, bytes: Number(m.bytes), sha: m.sha256, name: m.file_name })
export const recordingOf = l => ({ key: `${l.couple_id}/thu/${l.id}`, bytes: Number(l.bytes), sha: null, name: 'thư ghi âm hoặc quay video' })
