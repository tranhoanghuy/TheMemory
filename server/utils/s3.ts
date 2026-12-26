import { get as httpGet, type IncomingMessage } from 'node:http'
import { get as httpsGet } from 'node:https'
import { AwsClient } from 'aws4fetch'

/** Kho tệp theo giao thức S3: Cloudflare R2 khi chạy thật, VersityGW khi chạy trên máy */
let client: AwsClient | undefined
const aws = () => client ??= new AwsClient({ accessKeyId: config().S3_ACCESS_KEY_ID, secretAccessKey: config().S3_SECRET_ACCESS_KEY, region: config().S3_REGION, service: 's3', retries: 3 })
const url = (key: string, q: Record<string, string> = {}) => {
  const u = new URL(`${config().S3_ENDPOINT.replace(/\/$/, '')}/${config().S3_BUCKET}/${key}`)
  for (const [k, v] of Object.entries(q)) u.searchParams.set(k, v)
  return u.toString()
}
const tag = (xml: string, name: string) => new RegExp(`<${name}>([^<]*)</${name}>`).exec(xml)?.[1]

async function call(key: string, init: { method?: string, body?: string | Uint8Array<ArrayBuffer>, headers?: Record<string, string> } = {}, q: Record<string, string> = {}) {
  const r = await aws().fetch(url(key, q), init)
  if (!r.ok) {
    const text = await r.text()
    console.error('[s3]', init.method ?? 'GET', r.status, tag(text, 'Code'))
    throw Object.assign(new Error('s3'), { status: r.status, code: tag(text, 'Code') })
  }
  return r
}

export const originalKey = (couple: string, id: string) => `${couple}/${id}/original`
export const sizeKey = (couple: string, id: string, size: 'sm' | 'hi') => `${couple}/${id}/${size}.webp`

export async function startMultipart(key: string, type: string) {
  const id = tag(await (await call(key, { method: 'POST', headers: { 'content-type': type } }, { uploads: '' })).text(), 'UploadId')
  if (!id) throw new Error('s3: thiếu UploadId')
  return id.replaceAll('&amp;', '&')
}
export async function listParts(key: string, uploadId: string) {
  const xml = await (await call(key, {}, { uploadId, 'max-parts': '1000' })).text()
  return [...xml.matchAll(/<Part>([\s\S]*?)<\/Part>/g)].map(m => ({ n: Number(tag(m[1]!, 'PartNumber')), etag: tag(m[1]!, 'ETag')!, size: Number(tag(m[1]!, 'Size')) }))
}
export async function finishMultipart(key: string, uploadId: string, parts: { n: number, etag: string }[]) {
  const body = `<CompleteMultipartUpload>${[...parts].sort((a, b) => a.n - b.n).map(p => `<Part><PartNumber>${p.n}</PartNumber><ETag>${p.etag}</ETag></Part>`).join('')}</CompleteMultipartUpload>`
  const xml = await (await call(key, { method: 'POST', body }, { uploadId })).text()
  if (/<Error>/.test(xml)) throw new Error('s3: không ghép được tệp') // S3 có thể trả 200 kèm lỗi
}
export const getObject = async (key: string) => Buffer.from(await (await call(key)).arrayBuffer())
export const putObject = (key: string, body: Buffer, type: string) =>
  call(key, { method: 'PUT', body: new Uint8Array(body), headers: { 'content-type': type, 'cache-control': 'private, max-age=31536000, immutable' } })
const gone = (e: { status?: number }) => { if (e.status !== 404) throw e }
/** Xóa cho bằng được: kho báo lỗi thì ném lỗi, tệp không còn (404) thì coi như đã xóa */
export const eraseObject = async (key: string) => { await call(key, { method: 'DELETE' }).catch(gone) }
export const eraseMultipart = async (key: string, uploadId: string) => { await call(key, { method: 'DELETE' }, { uploadId }).catch(gone) }

export async function signPart(key: string, uploadId: string, n: number) {
  return (await aws().sign(url(key, { uploadId, 'partNumber': String(n), 'X-Amz-Expires': '3600' }), { method: 'PUT', aws: { signQuery: true } })).url
}
/** Link xem có hạn. Mốc ký làm tròn 6 giờ để link giữ nguyên và trình duyệt dùng lại được cache. */
export const signView = (key: string) => signFloored(key)
async function signFloored(key: string, q: Record<string, string> = {}) {
  const step = 6 * 3600e3, at = new Date(Math.floor(Date.now() / step) * step).toISOString().replace(/[:-]|\.\d{3}/g, '')
  return (await aws().sign(url(key, { ...q, 'X-Amz-Expires': '86400' }), { method: 'GET', aws: { signQuery: true, datetime: at } })).url
}
export async function signDownload(key: string, name: string) {
  const disposition = `attachment; filename="anh"; filename*=UTF-8''${encodeURIComponent(name)}`
  return (await aws().sign(url(key, { 'X-Amz-Expires': '300', 'response-content-disposition': disposition }), { method: 'GET', aws: { signQuery: true } })).url
}
export const getRange = async (key: string, from: number, to: number) => Buffer.from(await (await call(key, { headers: { range: `bytes=${from}-${to}` } })).arrayBuffer())
const LIST_FROM = 200
/** Đọc danh sách tệp của kho, 1000 tên mỗi lượt. Mã ảnh là số ngẫu nhiên nên chia theo chữ đầu để đọc song song. */
async function present(keys: string[]) {
  const have = new Set<string>(), left = [...new Set(keys.map(k => k.slice(0, k.indexOf('/') + 2)))]
  const work = async () => {
    for (let prefix = left.pop(); prefix; prefix = left.pop()) {
      for (let token = ''; ;) {
        const xml = await (await call('', {}, { 'list-type': '2', prefix, 'max-keys': '1000', ...(token ? { 'continuation-token': token } : {}) })).text()
        for (const m of xml.matchAll(/<Key>([^<]*)<\/Key>/g)) have.add(m[1]!)
        token = tag(xml, 'IsTruncated') === 'true' ? (tag(xml, 'NextContinuationToken') ?? '').replaceAll('&amp;', '&') : ''
        if (!token) break
      }
    }
  }
  await Promise.all(Array.from({ length: 8 }, work))
  return have
}
/** Trong các tệp này, tệp nào không có trên kho. Nhiều tệp thì đọc danh sách trước, chỉ hỏi riêng những tệp vắng mặt. Chỉ tính là mất khi kho trả lời rõ NoSuchKey; mọi lỗi khác (kho hỏng, sai tên kho, mạng đứt) thì ném lỗi. */
export async function absent(keys: string[]) {
  const lost = new Set<string>(), left = [...keys]
  if (keys.length > LIST_FROM) {
    const have = await present(keys).catch(() => null) // kho không cho đọc danh sách thì hỏi từng tệp như cũ
    if (have) left.splice(0, left.length, ...keys.filter(k => !have.has(k)))
  }
  const work = async () => {
    for (let k = left.pop(); k; k = left.pop()) {
      try { await getRange(k, 0, 0) }
      catch (e) { if ((e as { code?: string }).code === 'NoSuchKey') lost.add(k); else { left.length = 0; throw e } }
    }
  }
  await Promise.all(Array.from({ length: 24 }, work))
  return lost
}
/** Đọc tệp lớn theo dòng. Không dùng fetch: trên Node 22 nó có thể làm sập tiến trình khi bên nhận chậm hơn kho. */
export async function getStream(key: string): Promise<AsyncIterable<Uint8Array>> {
  const link = await signBrief(key)
  return new Promise((ok, no) => {
    const got = (r: IncomingMessage) => { if (r.statusCode === 200) ok(r); else { r.resume(); no(Object.assign(new Error('s3'), { status: r.statusCode })) } }
    ;(link.startsWith('https:') ? httpsGet : httpGet)(link, got).on('error', no)
  })
}
/** Link phát video: tệp gốc lưu không kèm loại, nên nêu rõ để Safari chịu phát */
export const signMedia = (key: string, mime: string) => signFloored(key, { 'response-content-type': mime })
export const signVideo = (key: string) => signMedia(key, 'video/mp4')
export const signPut = async (key: string) => (await aws().sign(url(key, { 'X-Amz-Expires': '3600' }), { method: 'PUT', aws: { signQuery: true } })).url
/** Link xem một giờ cho người ngoài: thu hồi xong thì ảnh cũng sớm hết xem được */
export const signBrief = async (key: string) => (await aws().sign(url(key, { 'X-Amz-Expires': '3600' }), { method: 'GET', aws: { signQuery: true } })).url
/** Số byte đang có trên kho; chưa có tệp thì là 0 */
export const sizeOf = (key: string) => call(key, { method: 'HEAD' }).then(r => Number(r.headers.get('content-length')), (e) => { if (e.status === 404) return 0; throw e })
