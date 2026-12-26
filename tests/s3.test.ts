import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { absent } from '../server/utils/s3'

/* Kho giả: đếm số lần bị hỏi, chia trang danh sách, và có thể hỏng */
const have = new Set<string>(), asked = { list: 0, one: 0 }
let listing: 'ok' | 'cấm' = 'ok', broken = false
const server = createServer((q, r) => {
  const u = new URL(q.url!, 'http://kho'), send = (code: number, body = '') => { r.writeHead(code); r.end(body) }
  if (u.searchParams.has('list-type')) {
    asked.list++
    if (listing === 'cấm') return send(403, '<Error><Code>AccessDenied</Code></Error>')
    const all = [...have].filter(k => k.startsWith(u.searchParams.get('prefix')!)).sort(), from = Number((u.searchParams.get('continuation-token') ?? '0').split('&').at(-1)), page = all.slice(from, from + 100), more = from + 100 < all.length
    return send(200, `<ListBucketResult><IsTruncated>${more}</IsTruncated>${page.map(k => `<Contents><Key>${k}</Key></Contents>`).join('')}${more ? `<NextContinuationToken>a&amp;${from + 100}</NextContinuationToken>` : ''}</ListBucketResult>`)
  }
  asked.one++
  if (broken) return send(403, '<Error><Code>AccessDenied</Code></Error>')
  return have.has(u.pathname.replace('/anh/', '')) ? send(206, 'x') : send(404, '<Error><Code>NoSuchKey</Code></Error>')
})
beforeAll(async () => {
  await new Promise<void>(ok => server.listen(0, '127.0.0.1', ok))
  vi.stubGlobal('config', () => ({ S3_ENDPOINT: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, S3_BUCKET: 'anh', S3_REGION: 'auto', S3_ACCESS_KEY_ID: 'a', S3_SECRET_ACCESS_KEY: 'b' }))
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterAll(() => { server.close(); vi.unstubAllGlobals() })
const keys = Array.from({ length: 600 }, (_, i) => `kho/${(i % 16).toString(16)}${i}/original`)
beforeEach(() => { have.clear(); keys.forEach(k => have.add(k)); asked.list = asked.one = 0; listing = 'ok'; broken = false })

describe('tìm tệp mất trước khi gói ZIP', () => {
  it('nhiều tệp thì đọc danh sách, không hỏi từng tệp', async () => {
    expect((await absent(keys)).size).toBe(0)
    expect(asked).toEqual({ list: 16, one: 0 })
  })
  it('danh sách dài hơn một trang vẫn đọc đủ', async () => {
    const many = Array.from({ length: 350 }, (_, i) => `kho/a${i}/original`)
    many.forEach(k => have.add(k))
    expect((await absent(many)).size).toBe(0); expect(asked.one).toBe(0); expect(asked.list).toBeGreaterThan(3)
  })
  it('tệp vắng mặt thì hỏi lại đúng tệp đó rồi mới coi là mất', async () => {
    have.delete(keys[7]!); have.delete(keys[300]!)
    expect([...await absent(keys)].sort()).toEqual([keys[7], keys[300]].sort()); expect(asked.one).toBe(2)
  })
  it('không đọc được danh sách thì hỏi từng tệp như cũ', async () => {
    listing = 'cấm'; have.delete(keys[5]!)
    expect([...await absent(keys)]).toEqual([keys[5]]); expect(asked.one).toBe(600)
  })
  it('kho lỗi thì báo lỗi, không coi là mất', async () => {
    have.delete(keys[5]!); broken = true
    await expect(absent(keys)).rejects.toThrow()
  })
  it('ít tệp thì hỏi thẳng', async () => { await absent(keys.slice(0, 5)); expect(asked).toEqual({ list: 0, one: 5 }) })
})
