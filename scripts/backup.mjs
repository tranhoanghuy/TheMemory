// Sao lưu ra một thư mục, nên đặt ở ổ cứng khác. Chỉ thêm, không bao giờ xóa bản đã sao.
//   npm run backup -- /duong/dan            chép những tệp chưa có, đối chiếu mã băm từng tệp
//   npm run backup -- /duong/dan --verify   đọc lại toàn bộ bản sao, tìm tệp hỏng hoặc thiếu
import { createHash } from 'node:crypto'
import { createReadStream, createWriteStream } from 'node:fs'
import { mkdir, rename, rm, stat, writeFile } from 'node:fs/promises'
import { get as httpGet } from 'node:http'
import { get as httpsGet } from 'node:https'
import { dirname, join } from 'node:path'
import { Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { createClient } from '@supabase/supabase-js'
import { AwsClient } from 'aws4fetch'

const [root, flag] = process.argv.slice(2), e = process.env
if (!root || root.startsWith('--')) { console.error('Thiếu thư mục đích. Ví dụ: npm run backup -- /media/o-cung/ky-niem'); process.exit(2) }
const db = createClient(e.SUPABASE_URL, e.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } })
const aws = new AwsClient({ accessKeyId: e.S3_ACCESS_KEY_ID, secretAccessKey: e.S3_SECRET_ACCESS_KEY, region: e.S3_REGION, service: 's3', retries: 3 })

async function table(name, key) {
  const all = []
  for (let from = 0; ; from += 1000) {
    let q = db.from(name).select('*'); for (const k of key) q = q.order(k)
    const { data, error } = await q.range(from, from + 999)
    if (error) throw new Error(`${name}: ${error.message}`)
    all.push(...data); if (data.length < 1000) return all
  }
}
const hashFile = async (p) => { const h = createHash('sha256'); for await (const c of createReadStream(p)) h.update(c); return h.digest('hex') }
const sizeOf = p => stat(p).then(s => s.size, () => -1)
// Không dùng fetch: trên Node 22 nó có thể làm sập tiến trình khi ổ đĩa chậm hơn mạng
async function open(key) {
  const { url } = await aws.sign(`${e.S3_ENDPOINT.replace(/\/$/, '')}/${e.S3_BUCKET}/${key}?X-Amz-Expires=3600`, { aws: { signQuery: true } })
  return new Promise((ok, no) => (url.startsWith('https:') ? httpsGet : httpGet)(url, (r) => { if (r.statusCode === 200) ok(r); else { r.resume(); no(new Error(`kho trả ${r.statusCode}`)) } }).on('error', no))
}
async function copy(f, path) {
  const body = await open(f.key)
  const h = createHash('sha256'), part = `${path}.part`
  await mkdir(dirname(path), { recursive: true })
  await pipeline(body, new Transform({ transform(c, _, done) { h.update(c); done(null, c) } }), createWriteStream(part))
  if (await sizeOf(part) !== f.bytes || (f.sha && h.digest('hex') !== f.sha)) { await rm(part); throw new Error('nội dung không khớp') }
  await rename(part, path) // đủ và đúng rồi mới mang tên thật
}

const tables = { couples: ['id'], members: ['user_id'], memories: ['id'], reels: ['id'], reel_items: ['reel_id', 'memory_id'], notes: ['memory_id', 'author'], letters: ['id'], letter_views: ['letter_id', 'user_id'], letter_drafts: ['author'], rolls: ['id'], roll_views: ['roll_id', 'user_id'] }, data = {}
for (const [t, key] of Object.entries(tables)) data[t] = await table(t, key)
const files = [
  ...data.memories.filter(m => m.status === 'ready' && !m.purging_at).map(m => ({ key: `${m.couple_id}/${m.id}/original`, bytes: Number(m.bytes), sha: m.sha256, name: m.file_name })),
  ...data.letters.filter(l => l.sealed_at && l.bytes).map(l => ({ key: `${l.couple_id}/thu/${l.id}`, bytes: Number(l.bytes), sha: null, name: 'thư' })),
]
let copied = 0, kept = 0; const bad = []
const queue = [...files]
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let f; (f = queue.shift());) {
    const path = join(root, 'tep', f.key)
    try {
      if (await sizeOf(path) === f.bytes) { if (flag === '--verify' && f.sha && await hashFile(path) !== f.sha) throw new Error('bản sao bị hỏng'); kept++ }
      else if (flag === '--verify') throw new Error('thiếu trong bản sao')
      else { await copy(f, path); copied++ }
    }
    catch (err) { await rm(`${path}.part`, { force: true }); bad.push(`${f.name} (${f.key}): ${err.message}`) }
  }
}))
if (flag !== '--verify') { await mkdir(join(root, 'du-lieu'), { recursive: true }); await writeFile(join(root, 'du-lieu', `${new Date().toISOString().replace(/[:.]/g, '-')}.json`), JSON.stringify(data)) }
console.log(flag === '--verify' ? `Đã đối chiếu ${files.length} tệp, ${kept} tệp còn tốt.` : `Chép mới ${copied} tệp, ${kept} tệp đã có.`)
if (bad.length) { console.error(`${bad.length} tệp có vấn đề:\n${bad.join('\n')}`); process.exitCode = 1 }
