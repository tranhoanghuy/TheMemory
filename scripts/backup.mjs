// Sao lưu ra một thư mục, nên đặt ở ổ cứng khác. Chỉ thêm, không bao giờ xóa bản đã sao.
//   npm run backup -- /duong/dan            chép những tệp chưa có, đối chiếu mã băm từng tệp
//   npm run backup -- /duong/dan --verify   đọc lại toàn bộ bản sao, tìm tệp hỏng hoặc thiếu
import { createHash } from 'node:crypto'
import { createWriteStream } from 'node:fs'
import { mkdir, rename, rm } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { LEDGER, TABLES, db, displayKeys, hashFile, openObject, originalOf, pool, readJson, recordingOf, saveText, sizeOf } from './store.mjs'

const [root, flag] = process.argv.slice(2), verify = flag === '--verify'
if (!root || root.startsWith('--') || (flag && !verify)) { console.error('Thiếu thư mục đích hoặc sai cờ. Ví dụ: npm run backup -- /media/o-cung/ky-niem'); process.exit(2) }

async function table(name, key) {
  const all = []
  for (let from = 0; ; from += 1000) {
    let q = db.from(name).select('*'); for (const k of key) q = q.order(k)
    const { data, error } = await q.range(from, from + 999)
    if (error) throw new Error(`${name}: ${error.message}`)
    all.push(...data); if (data.length < 1000) return all
  }
}
/** Chép một tệp, trả về dung lượng và mã băm. want: điều database biết về tệp này. */
async function copy(key, path, want = {}) {
  const body = await openObject(key), h = createHash('sha256'), part = `${path}.part`
  let bytes = 0
  await mkdir(dirname(path), { recursive: true })
  await pipeline(body, new Transform({ transform(c, _, done) { h.update(c); bytes += c.length; done(null, c) } }), createWriteStream(part))
  const sha = h.digest('hex')
  if (await sizeOf(part) !== bytes || (want.bytes && bytes !== want.bytes) || (want.sha && sha !== want.sha)) throw new Error('nội dung không khớp')
  await rename(part, path) // đủ và đúng rồi mới mang tên thật
  return { bytes, sha256: sha }
}

// memories đọc trước rolls và reel_items: thêm ảnh đúng lúc đang sao lưu thì chỉ dư dòng con, lệnh khôi phục biết bỏ
const data = {}
for (const t of ['couples', 'members', 'memories', ...Object.keys(TABLES).filter(t => !['couples', 'members', 'memories'].includes(t))]) data[t] = await table(t, TABLES[t])
const live = data.memories.filter(m => m.status === 'ready' && !m.purging_at)
const files = [...live.map(originalOf), ...data.letters.filter(l => l.sealed_at && l.bytes).map(recordingOf)]
const book = join(root, LEDGER), ledger = await readJson(book).catch((err) => { if (err.code === 'ENOENT') return {}; throw new Error(`${LEDGER} bị hỏng: ${err.message}`) })
let unsure = 0, copied = 0, kept = 0; const bad = []
const at = key => join(root, 'tep', key)
const trouble = async (name, key, err) => { await rm(`${at(key)}.part`, { force: true }); bad.push(`${name} (${key}): ${err.message}`) }
await pool(files, async (f) => {
  try {
    const sha = f.sha ?? ledger[f.key]?.sha256 // thư ghi âm, video: mã băm nằm trong sổ
    if (await sizeOf(at(f.key)) === f.bytes && (sha || verify)) { if (!sha) unsure++; else if (verify && await hashFile(at(f.key)) !== sha) throw new Error('bản sao bị hỏng'); kept++ }
    else if (verify) throw new Error('thiếu trong bản sao')
    else { const got = await copy(f.key, at(f.key), f); if (!f.sha) ledger[f.key] = got; copied++ }
  }
  catch (err) { await trouble(f.name, f.key, err) }
})

/* Bản hiển thị: database không giữ mã băm nên ghi sổ riêng ngay lúc chép */
const save = () => saveText(book, JSON.stringify(ledger)), lacking = new Set()
let drawn = 0, same = 0, saving = Promise.resolve()
await pool(live.flatMap(m => displayKeys(m).map(key => ({ key, m }))), async ({ key, m }) => {
  const size = await sizeOf(at(key)), known = ledger[key]
  try {
    if (known && size === known.bytes) { if (verify && await hashFile(at(key)) !== known.sha256) throw new Error('bản hiển thị trong bản sao bị hỏng'); same++ }
    else if (verify) { if (known && size >= 0) throw new Error('bản hiển thị trong bản sao bị hỏng'); lacking.add(m.id) }
    else { ledger[key] = await copy(key, at(key)); if (++drawn % 200 === 0) await (saving = saving.then(save)) }
  }
  catch (err) { await trouble(`Bản hiển thị của ${m.file_name}`, key, err) }
})
if (!verify) {
  await saving; await mkdir(join(root, 'du-lieu'), { recursive: true }); await save()
  await saveText(join(root, 'du-lieu', `${new Date().toISOString().replace(/[:.]/g, '-')}.json`), JSON.stringify(data))
}
console.log(verify ? `Đã đối chiếu ${files.length} tệp gốc, ${kept} tệp còn tốt; ${same} bản hiển thị còn tốt.` : `Chép mới ${copied} tệp, ${kept} tệp đã có. Bản hiển thị: chép mới ${drawn}, đã có ${same}.`)
if (lacking.size) console.log(`Thiếu bản hiển thị của ${lacking.size} tấm. Đây không phải mất ảnh gốc: chạy lại lệnh sao lưu để chép thêm, hoặc để lệnh khôi phục tạo lại.`)
if (unsure) console.log(`${unsure} thư ghi âm hoặc video mới đối chiếu được dung lượng. Chạy lại lệnh sao lưu một lần để ghi mã băm.`)
if (bad.length) { console.error(`${bad.length} tệp có vấn đề:\n${bad.join('\n')}`); process.exitCode = 1 }
