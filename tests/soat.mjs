// Tự soát: kho 20.000 ảnh, tốc độ tải, khả năng tiếp cận. Cần bản build ở 4311 và Supabase trên máy (npm run local).
// Chạy: node --env-file=.env.local tests/soat.mjs [thư mục ảnh chụp]
import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'
import { chromium } from 'playwright-core'

const U = process.env.URL ?? 'http://localhost:4311', OUT = process.argv[2], env = process.env, N = 20000
let bad = 0
const ok = (name, pass, extra = '') => { if (!pass) bad++; console.log(`${pass ? 'ĐẠT ' : 'HỎNG'} ${name} ${extra === '' ? '' : JSON.stringify(extra)}`) }
const browser = await chromium.launch({ channel: process.platform === 'win32' ? 'msedge' : 'chrome' })
const pics = [2, 3, 5].map(i => readFileSync(`public/samples/0${i}-sm.webp`))
const open = async (opts = {}) => {
  const c = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'light', ...opts })
  await c.route(u => u.href.startsWith(env.S3_ENDPOINT), r => r.fulfill({ body: pics[r.request().url().charCodeAt(70) % 3], contentType: 'image/webp', headers: { 'access-control-allow-origin': '*' } })) // 20.000 dòng dữ liệu, không cần 20.000 tệp
  const p = await c.newPage(); p.on('pageerror', e => ok('lỗi JS', false, e.message))
  await p.addInitScript(() => { if (location.protocol === 'about:') return; localStorage.setItem('intro', '1'); localStorage.setItem('soi', '1'); window.V = { lcp: 0, cls: 0, inp: 0 }
    new PerformanceObserver(l => { for (const e of l.getEntries()) V.lcp = e.startTime }).observe({ type: 'largest-contentful-paint', buffered: true })
    new PerformanceObserver(l => { for (const e of l.getEntries()) if (!e.hadRecentInput) V.cls += e.value }).observe({ type: 'layout-shift', buffered: true })
    new PerformanceObserver(l => { for (const e of l.getEntries()) if (e.interactionId) V.inp = Math.max(V.inp, e.duration) }).observe({ type: 'event', durationThreshold: 16, buffered: true }) })
  return p
}
const email = `t${randomBytes(6).toString('hex')}@example.com`, password = 'mot-cau-dai-de-nho', p = await open()
const call = async (method, path, data) => { const t = Date.now(), r = await p.request.fetch(U + path, { method, data, headers: { origin: U } }), d = await r.json().catch(() => null); return { ms: Date.now() - t, status: r.status(), data: d } }
await call('POST', '/api/auth/signup', { email, password, name: 'An' })
const anon = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, { auth: { persistSession: false } }), uid = (await anon.auth.signInWithPassword({ email, password })).data.user.id
// 150 cuộn trải 12 năm; cuộn số 1 có 1.500 tấm, còn lại chia đều
const sql = input => execFileSync('docker', ['exec', '-i', env.DB ?? 'supabase_db_the-memory', 'psql', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1', '-q'], { input })
// Dòng giả có client_key trùng id. Dọn trước và sau, để không lẫn vào bài kiểm tra sao lưu.
const sweep = () => sql(`with gone as (delete from public.memories where client_key = id::text returning id) select count(*) from gone; delete from public.reels r where not exists (select 1 from public.reel_items x where x.reel_id = r.id);`)
sweep()
sql(`
do $$ declare c uuid := (select couple_id from public.members where user_id = '${uid}'); begin
  create temp table r as select g as n, gen_random_uuid() as id, timestamp '2014-06-01' + g * interval '29 days' as at, (array['Huế','Đà Lạt','Hội An','Hà Nội','Sa Pa'])[g % 5 + 1] as place from generate_series(1, 150) g;
  insert into public.reels (id, couple_id) select id, c from r;
  create temp table m as select gen_random_uuid() as id, case when g <= 1500 then 1 else 2 + g % 149 end as n, g from generate_series(1, ${N}) g;
  insert into public.memories (id, couple_id, uploaded_by, status, file_name, mime, bytes, client_key, sha256, width, height, blur, taken_at, place)
    select m.id, c, '${uid}', 'ready', 'IMG_' || g || '.jpg', 'image/jpeg', 3000000, m.id::text, md5(m.id::text), 640, 427, 'data:,', r.at + (g % 1440) * interval '1 minute' + (g % 4) * interval '1 day', r.place from m join r using (n);
  insert into public.reel_items select r.id, m.id from m join r using (n);
  insert into public.notes select id, '${uid}', 'Trời mưa cả buổi' from m where g % 40 = 0;
  update public.memories set recall = false where id in (select id from m) and to_char(taken_at, 'MMDD') = to_char(now() at time zone 'Asia/Ho_Chi_Minh', 'MMDD');
  update public.memories set recall = true, taken_at = (now() at time zone 'Asia/Ho_Chi_Minh')::date - interval '3 years' + interval '9 hours' where id in (select id from m where n = 30 limit 1);
end $$; analyze public.memories; analyze public.reel_items; analyze public.notes;`)

const times = {}
for (const [n, path] of Object.entries({ 'danh sách cuộn': '/api/reels', 'bày bàn': '/api/reels/view', 'một đoạn kho': '/api/memories?size=48', 'tìm chữ': '/api/memories?q=da+lat+mua&size=48', 'lọc năm, sâu': '/api/memories?nam=2018&from=1200&size=48', 'dung lượng': '/api/export' })) { const t = []; for (let i = 0; i < 3; i++) t.push((await call('GET', path)).ms); times[n] = Math.min(...t) }
ok('mọi API dưới 500ms với 20.000 ảnh', Object.values(times).every(t => t < 500), times)

await p.goto(`${U}/kho`); await p.locator('.tile').first().waitFor(); await p.waitForTimeout(500)
const roll = await p.evaluate(async () => { const f = [], end = document.documentElement.scrollHeight; let last = performance.now(), y = 0; const t0 = last
  await new Promise((done) => { const go = (t) => { f.push(t - last); last = t; scrollTo(0, y += 90); t - t0 > 4000 ? done() : requestAnimationFrame(go) }; requestAnimationFrame(go) })
  f.sort((a, b) => a - b); return { p50: Math.round(f[f.length >> 1]), p95: Math.round(f[Math.floor(f.length * .95)]), max: Math.round(f.at(-1)), tiles: document.querySelectorAll('.tile').length, nodes: document.querySelectorAll('*').length, px: end } })
ok('cuộn mượt với 20.000 ảnh (p95 dưới 34ms)', roll.p95 < 34, roll)
if (OUT) { await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(500); await p.screenshot({ path: `${OUT}/kho-20k.png` }) }
const month = p.locator('select.jump'), target = (await call('GET', '/api/reels')).data[97], t = Date.now()
await month.selectOption(target.id)
await p.waitForFunction(id => { const s = document.getElementById(`r-${id}`), r = s?.getBoundingClientRect(), i = s?.querySelector('.tile img'); return r && Math.abs(r.top) < 400 && i?.complete && i.naturalWidth }, target.id, { polling: 16, timeout: 8000 }); ok('nhảy tới một tháng bất kỳ dưới 1 giây', Date.now() - t < 1000, Date.now() - t)

const rail = p.locator('.when'), rb = await rail.boundingBox(); await p.mouse.click(rb.x + 20, rb.y + rb.height * .7); await p.waitForTimeout(900)
const told = await rail.getAttribute('aria-valuetext'), top = await p.evaluate(() => [...document.querySelectorAll('.rolls section')].find(s => s.getBoundingClientRect().bottom > 200).querySelector('.soft').textContent)
ok('thanh thời gian đưa tới đúng tháng', top.includes(told.toLowerCase()), [told, top]); await rail.focus(); await p.keyboard.press('ArrowDown'); ok('dùng được bằng bàn phím', await rail.getAttribute('aria-valuetext') !== told); if (OUT) { await p.waitForTimeout(700); await p.screenshot({ path: `${OUT}/thanh.png` }) }

/* Dải phim dưới ảnh (chỉ có trên máy tính) */
await p.locator('.tile').nth(1).click(); await p.locator('.frames button').first().waitFor(); await p.waitForTimeout(700)
const drawn = await p.locator('.frames button').count(); await p.locator('.frames').evaluate((s) => { s.scrollLeft = s.scrollWidth / 2 }); await p.waitForTimeout(500)
const seen = await p.locator('.frames button').evaluateAll(l => l.filter((b) => { const r = b.getBoundingClientRect(); return r.right > 0 && r.left < innerWidth }).map(b => Number(b.getAttribute('aria-label').match(/\d+/)[0])))
ok('dải phim chỉ vẽ khung gần, kéo tới giữa vẫn kín màn hình', drawn < 40 && seen.length >= 12 && seen[0] > 25, [drawn, seen[0], seen.at(-1)]); if (OUT) await p.screenshot({ path: `${OUT}/dai.png` })
await p.locator('.frames button').nth(20).click(); await p.waitForTimeout(700); ok('bấm khung giữa dải thì mở đúng tấm', await p.locator('.frames [aria-current="true"]').count() === 1); await p.keyboard.press('Escape'); await p.waitForTimeout(500)

/* Điện thoại tầm trung: CPU chậm 4 lần, mạng 4G */
const q = await open({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, storageState: await p.context().storageState() }), cdp = await q.context().newCDPSession(q)
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 }); await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 85, downloadThroughput: 9e6 / 8, uploadThroughput: 3e6 / 8 })
for (const path of ['/', '/kho', '/thu', '/settings']) { await q.goto(U + path); await q.waitForLoadState('networkidle'); await q.waitForTimeout(700); const v = await q.evaluate(() => ({ lcp: Math.round(V.lcp), cls: +V.cls.toFixed(3) })); ok(`tải ${path} trên điện thoại: LCP < 2,5s, CLS < 0,1`, v.lcp < 2500 && v.cls < 0.1, v) }
await q.goto(`${U}/kho`); await q.locator('.tile').first().waitFor(); await q.waitForTimeout(800); await q.getByRole('button', { name: 'Chọn nhiều' }).tap(); await q.locator('.tile').nth(1).tap(); await q.locator('.tile').nth(4).tap(); await q.getByRole('button', { name: 'Thôi chọn' }).tap(); await q.locator('.tile').nth(1).tap(); await q.waitForTimeout(1200); const inp = await q.evaluate(() => V.inp); ok('bấm nút trên điện thoại chậm phản hồi dưới 200ms', inp > 0 && inp < 200, inp)
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 }); await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 })

/* Ngày này năm xưa: ẩn rồi thì không gợi lại */
const now = new Intl.DateTimeFormat('sv-SE').format(new Date()), first = (await call('GET', `/api/recall?today=${now}`)).data
await q.goto(U); await q.getByRole('button', { name: 'Xem lại tấm này' }).waitFor(); await q.waitForTimeout(600); if (OUT) await q.screenshot({ path: `${OUT}/m-xua.png` }); await q.getByRole('button', { name: 'Xem lại tấm này' }).tap(); await q.waitForTimeout(500); if (OUT) await q.screenshot({ path: `${OUT}/m-xua-mo.png` }); await q.getByRole('button', { name: 'Không muốn được gợi lại' }).tap(); await q.getByRole('button', { name: 'Đừng gợi lại tấm này' }).tap(); await q.getByText('Sẽ không gợi lại').waitFor()
ok('ẩn khỏi Ngày này năm xưa', first.years === 3 && (await call('GET', `/api/recall?today=${now}`)).data?.memory.id !== first.memory.id); await Promise.all([q.waitForResponse(r => r.request().method() === 'PATCH'), q.getByRole('button', { name: /Hoàn tác/ }).tap()]); ok('hoàn tác thì gợi lại', (await call('GET', `/api/recall?today=${now}`)).data?.memory.id === first.memory.id)
await q.reload(); await q.waitForLoadState('networkidle'); await q.waitForTimeout(500); ok('mỗi ngày chỉ gợi một lần', await q.locator('.recall').count() === 0)
if (OUT) { await q.screenshot({ path: `${OUT}/m-ban.png` }); await q.goto(`${U}/kho`); await q.waitForLoadState('networkidle'); await q.waitForTimeout(500); await q.screenshot({ path: `${OUT}/m-kho.png` }) }

/* API hỏng thì nói rõ và cho tải lại, không giả vờ là trống */
await q.goto(U); await q.waitForLoadState('networkidle'); await q.route(/\/api\/(export|shares)$/, r => r.fulfill({ status: 500, json: {} }))
await q.getByRole('link', { name: 'Cài đặt' }).tap(); await q.getByText('Chưa đọc được dung lượng').waitFor({ timeout: 8000 }).catch(() => {})
const retry = q.getByRole('button', { name: 'Tải lại' }), broken = await retry.count(), lied = await q.getByText('Chưa có link nào').count(); if (OUT) await q.screenshot({ path: `${OUT}/m-loi.png`, fullPage: true })
await q.unroute(/\/api\/(export|shares)$/); if (broken === 2) { await retry.first().tap(); for (let i = 0; i < 40 && await retry.count() !== 1; i++) await q.waitForTimeout(100) }
ok('Cài đặt báo lỗi và tải lại được khi API hỏng', broken === 2 && !lied && await retry.count() === 1, [broken, lied, await retry.count()])

/* Khả năng tiếp cận: mọi màn hình, cả sáng lẫn tối, máy tính lẫn điện thoại */
const axe = readFileSync('node_modules/axe-core/axe.min.js', 'utf8'), found = new Map(), out = await open()
const check = async (page, where) => {
  await page.evaluate(axe)
  const r = await page.evaluate(() => axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] }).then(r => r.violations.map(v => ({ id: v.id, impact: v.impact, n: v.nodes.length, at: v.nodes[0].target.join(' '), why: v.nodes[0].any[0]?.message ?? v.help }))))
  for (const v of r) if (!found.has(v.id)) found.set(v.id, { ...v, where: [where] }); else found.get(v.id).where.push(where)
  const small = await page.evaluate(() => [...document.querySelectorAll('button, a, input:not([type=file]), select, textarea')].filter(e => e.checkVisibility() && !e.closest('.intro')).map(e => [e, e.getBoundingClientRect()]).filter(([, r]) => r.width && (r.height < 43.5 || r.width < 43.5)).map(([e, r]) => `${e.className || e.tagName} ${Math.round(r.width)}x${Math.round(r.height)}`))
  if (small.length) found.set(`nhỏ:${where}`, { where: [where], small: [...new Set(small)].slice(0, 4) })
}
const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, state = await p.context().storageState()
await Promise.all(['light', 'dark'].flatMap(theme => [{}, phone].map(async (kind) => {
  const page = await open({ ...kind, storageState: state }); await page.addInitScript(t => localStorage.setItem('light', t), theme)
  for (const path of ['/', '/kho', '/thu', '/settings', '/thung-rac', '/khong-goi-lai', '/offline', '/xem#x']) { await page.goto(U + path); await page.waitForTimeout(900); await check(page, `${path} ${theme} ${kind === phone ? 'điện thoại' : 'máy tính'}`) }
})))
await Promise.all(['light', 'dark'].flatMap(theme => [{}, { ...phone, viewport: { width: 360, height: 740 } }].map(async (kind) => {
  const page = await open(kind); await page.addInitScript(t => { if (location.protocol !== 'about:') localStorage.setItem('light', t) }, theme)
  for (const path of ['/login', '/quen-mat-khau', '/mat-khau-moi', `/mat-khau-moi#ma=${'a'.repeat(56)}`]) { await page.goto('about:blank'); await page.goto(U + path); await page.waitForLoadState('networkidle'); await check(page, `${path.slice(0, 20)} ${theme}`) }
})))
await p.goto(`${U}/kho`); await p.locator('.tile').first().click(); await p.waitForTimeout(900); await check(p, 'xem một tấm')
ok('khả năng tiếp cận', !found.size, [...found.values()].map(v => ({ ...v, where: v.where.length > 3 ? `${v.where.length} màn hình, vd ${v.where[0]}` : v.where })))
await browser.close(); sweep(); console.log(bad ? `${bad} mục hỏng` : 'Tất cả đạt'); process.exitCode = bad ? 1 : 0
