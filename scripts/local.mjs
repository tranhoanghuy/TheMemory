// Dựng môi trường trên máy: Supabase + kho S3, rồi ghi khóa vào .env.local
import { execSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { AwsClient } from 'aws4fetch'

const run = (c, o = {}) => execSync(c, { stdio: ['ignore', 'pipe', 'inherit'], encoding: 'utf8', ...o })
// Khóa kho tệp tạo riêng cho từng máy, chỉ nằm trong .env.local. Khóa cũ từng ghi trong repo thì thay luôn.
const had = (await readFile('.env.local', 'utf8').catch(() => '')).match(/^S3_SECRET_ACCESS_KEY=([^\s]+)/m)?.[1]
const secret = had && had !== 'local-only-secret' ? had : randomBytes(32).toString('hex')
run('npx supabase start -x realtime,storage-api,imgproxy,postgres-meta,studio,edge-runtime,logflare,vector,supavisor')
run('docker compose -f compose.local.yml up -d', { env: { ...process.env, S3_SECRET_ACCESS_KEY: secret } })
const e = Object.fromEntries(run('npx supabase status -o env').split(/\r?\n/).filter(l => l.includes('=')).map((l) => { const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1).replace(/^"|"$/g, '')] }))
const s3 = { S3_ENDPOINT: 'http://127.0.0.1:7070', S3_REGION: 'us-east-1', S3_BUCKET: 'memories', S3_ACCESS_KEY_ID: 'local', S3_SECRET_ACCESS_KEY: secret }
const aws = new AwsClient({ accessKeyId: s3.S3_ACCESS_KEY_ID, secretAccessKey: s3.S3_SECRET_ACCESS_KEY, region: s3.S3_REGION, service: 's3' })
for (let i = 0; ; i++) {
  try { const r = await aws.fetch(`${s3.S3_ENDPOINT}/${s3.S3_BUCKET}`, { method: 'PUT' }); if (r.ok || r.status === 409) break; throw new Error(await r.text()) }
  catch (err) { if (i > 15) throw err; await new Promise(r => setTimeout(r, 700)) }
}
await writeFile('.env.local', `${Object.entries({ SUPABASE_URL: e.API_URL, SUPABASE_ANON_KEY: e.ANON_KEY, SUPABASE_SERVICE_ROLE_KEY: e.SERVICE_ROLE_KEY, MAIL_URL: e.MAILPIT_URL ?? e.INBUCKET_URL ?? '', ...s3 }).map(([k, v]) => `${k}=${v}`).join('\n')}\n`)
console.log(`Xong. Chạy: npm run dev:local\nEmail web gửi trên máy này không ra ngoài, đọc tại: ${e.MAILPIT_URL ?? e.INBUCKET_URL ?? 'chưa bật, chạy npm run local:stop rồi npm run local'}`)
