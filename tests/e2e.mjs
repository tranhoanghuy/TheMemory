// Chạy: npm run build && PORT=4311 node .output/server/index.mjs, rồi: node tests/e2e.mjs [thư mục ảnh chụp]
import { chromium } from 'playwright-core'

const URL_ = process.env.URL ?? 'http://localhost:4311/demo', OUT = process.argv[2]
const browser = await chromium.launch({ channel: process.platform === 'win32' ? 'msedge' : 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : [])] })
let bad = 0
const ok = (name, pass, extra = '') => { if (!pass) bad++; console.log(`${pass ? 'ĐẠT ' : 'HỎNG'} ${name} ${extra}`) }
async function page(opts, query = '', seen = true) {
  const ctx = await browser.newContext(opts), p = await ctx.newPage()
  p.on('pageerror', e => ok('lỗi JS', false, e.message)); p.on('console', m => { if (m.type() === 'error' || /hydration/i.test(m.text())) ok('console', false, m.text()) })
  if (seen) await p.addInitScript(() => { localStorage.setItem('intro', '1'); localStorage.setItem('soi', '1') })
  await p.goto(URL_ + query)
  if (seen) { await p.waitForSelector('.intro', { state: 'detached' }); await p.waitForTimeout(300) }
  return p
}
const shot = (p, n) => OUT && p.screenshot({ path: `${OUT}/${n}.png` })
const world = p => p.locator('.world').evaluate(e => { const m = new DOMMatrix(getComputedStyle(e).transform); return { x: m.e, y: m.f, z: m.a } })
const lens = p => p.locator('.lens').evaluate(e => { const r = e.getBoundingClientRect(); return { on: getComputedStyle(e).visibility === 'visible', w: r.width, cx: r.x + r.width / 2, cy: r.y + r.height / 2 } })
const mid = async (p, i) => { const b = await p.locator(`.world [data-i="${i}"]`).boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 } }
const D = { viewport: { width: 1440, height: 900 }, colorScheme: 'light' }
const M = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, colorScheme: 'light' }

{ // Mở đầu lần đầu
  const p = await page(D, '', false)
  await p.waitForTimeout(300); await shot(p, 'intro')
  await p.waitForSelector('.intro', { state: 'detached' })
  const ms = Math.round(await p.evaluate(() => performance.now())); ok('mở đầu dưới 2,5 giây, tính cả tải trang', ms < 2500, ms)
  await p.waitForTimeout(700); ok('kính tự soi thử', (await lens(p)).on); await shot(p, 'demo')
  await p.context().close()
}
{ // Script chạy sớm bày bàn trước Vue nhưng không được sửa style mà Vue sẽ nhận lại, không thì lệch hydration
  const p = await (await browser.newContext({ ...D, serviceWorkers: 'block' })).newPage(); await p.route('**/_nuxt/**', r => r.request().resourceType() === 'script' ? r.abort() : r.continue())
  const sent = /class="world[^>]*?style="([^"]*)"/.exec(await (await p.goto(URL_)).text())?.[1], w = await p.locator('.world').evaluate(e => ({ style: e.getAttribute('style'), seen: getComputedStyle(e).visibility, at: getComputedStyle(e).transform }))
  ok('chưa có JS: bàn đã bày, style của Vue còn nguyên', !!sent && w.style === sent && w.seen === 'visible' && w.at !== 'none', JSON.stringify([sent, w])); await p.context().close()
}
{ // Máy tính
  const p = await page(D, '?loupe=gl')
  await shot(p, 'desk')
  ok('dùng WebGL', await p.locator('.lens canvas').count() === 1)
  const a = await mid(p, 5)
  await p.mouse.move(a.x - 60, a.y); await p.mouse.move(a.x + 20, a.y + 10, { steps: 8 }); await p.waitForTimeout(900)
  const l = await lens(p); ok('kính theo con trỏ', l.on && Math.abs(l.cx - a.x - 20) < 2 && l.w > 225, JSON.stringify(l))
  await shot(p, 'desk-lens')
  const w0 = await world(p); await p.mouse.wheel(0, -400); await p.waitForTimeout(300)
  const w1 = await world(p); ok('cuộn chuột để zoom', w1.z > w0.z * 1.3)
  await p.waitForTimeout(500); await shot(p, 'desk-zoom')
  await p.mouse.down(); await p.mouse.move(a.x - 130, a.y - 60, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(700)
  const w2 = await world(p); ok('kéo bàn, không mở nhầm ảnh', w2.x < w1.x - 100 && await p.locator('dialog[open]').count() === 0)
  await p.getByRole('button', { name: 'Thấy cả bàn' }).click(); await p.waitForTimeout(900)
  const b = await mid(p, 3)
  await p.mouse.click(b.x, b.y); await p.waitForTimeout(110); await shot(p, 'open-mid'); await p.waitForTimeout(1200); await shot(p, 'open')
  ok('mở chi tiết', await p.locator('dialog[open]').count() === 1)
  await p.keyboard.press('ArrowRight'); await p.waitForTimeout(120); await shot(p, 'next-mid'); await p.waitForTimeout(900)
  ok('mũi tên sang tấm sau', (await p.locator('.count').textContent()).includes('Tấm 5'))
  await p.keyboard.press('Escape'); await p.waitForTimeout(1300)
  ok('Esc đặt lại bàn', await p.locator('dialog[open]').count() === 0)
  ok('tấm phim về chỗ', await p.locator('.slide.gone').count() === 0)
  // Mở rồi đóng ngay khi đang bay
  await p.mouse.click(b.x, b.y); await p.waitForTimeout(80); await p.keyboard.press('Escape'); await p.waitForTimeout(1300)
  ok('đóng giữa chừng', await p.locator('dialog[open]').count() === 0)
  // Xếp phim
  await p.getByRole('button', { name: 'Xếp phim' }).click()
  const c0 = await mid(p, 8); await p.mouse.move(c0.x, c0.y); await p.mouse.down(); await p.mouse.move(c0.x + 70, c0.y + 30, { steps: 5 }); await p.mouse.up()
  const c1 = await mid(p, 8); ok('kéo để xếp phim', Math.abs(c1.x - c0.x - 70) < 4, `${c1.x - c0.x}`)
  await p.mouse.click(c1.x, c1.y); await p.mouse.click(c0.x, c0.y); await p.waitForTimeout(800)
  const c2 = await mid(p, 8); ok('chạm để nhấc, chạm để đặt', Math.abs(c2.x - c0.x) < 3)
  await p.keyboard.press('Escape')
  // Phòng tối
  await p.getByRole('button', { name: 'Vào phòng tối' }).click(); const e = await mid(p, 1); await p.mouse.move(e.x + 40, e.y + 30, { steps: 5 }); await p.waitForTimeout(900); await shot(p, 'dark')
  await p.getByRole('button', { name: 'Xem danh sách' }).click(); await p.waitForTimeout(600); await shot(p, 'list')
  await p.locator('.list [data-id]').nth(1).click(); await p.waitForTimeout(1200); ok('mở từ danh sách', await p.locator('dialog[open]').count() === 1); await shot(p, 'open-dark')
  await p.context().close()
}
{ // Bàn phím
  const p = await page(D, '?loupe=gl')
  await p.keyboard.press('Tab'); await p.waitForTimeout(500)
  ok('Tab vào tấm đầu, kính tới theo', (await lens(p)).on && await p.evaluate(() => document.activeElement.dataset.i) === '0')
  await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowDown'); await p.waitForTimeout(700); await shot(p, 'keys')
  const id = await p.evaluate(() => document.activeElement.dataset.id); ok('mũi tên đổi tấm', id !== '01', id)
  await p.keyboard.press('Enter'); await p.waitForTimeout(900); ok('Enter để mở', await p.locator('dialog[open]').count() === 1)
  await p.keyboard.press('Escape'); await p.waitForTimeout(1200); ok('focus về tấm cũ', await p.evaluate(() => document.activeElement.dataset.id) === id)
  await p.context().close()
}
{ // Điện thoại
  const p = await page(M, '?loupe=gl'); await shot(p, 'phone')
  const cdp = await p.context().newCDPSession(p), T = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) })
  const a = await mid(p, 4)
  await T('touchStart', [a.x, a.y]); await p.waitForTimeout(420); await T('touchMove', [a.x + 12, a.y + 6]); await p.waitForTimeout(700)
  const l = await lens(p); ok('nhấn giữ gọi kính, kính nằm trên ngón tay', l.on && l.cy < a.y - 80, JSON.stringify(l)); await shot(p, 'phone-lens')
  await T('touchEnd'); await p.waitForTimeout(400); ok('thả tay cất kính', !(await lens(p)).on && await p.locator('dialog[open]').count() === 0)
  const w0 = await world(p); await T('touchStart', [150, 400], [240, 500]); for (let i = 1; i < 9; i++) await T('touchMove', [150 - i * 8, 400 - i * 8], [240 + i * 8, 500 + i * 8]); await T('touchEnd'); await p.waitForTimeout(300)
  ok('chụm để zoom', (await world(p)).z > w0.z * 1.5)
  await p.getByRole('button', { name: 'Tùy chọn' }).tap(); await p.waitForTimeout(300); await shot(p, 'phone-tuy-chon'); await p.getByRole('button', { name: 'Thấy cả bàn' }).tap(); await p.waitForTimeout(900); await shot(p, 'phone-fit')
  const b = await mid(p, 2); await p.touchscreen.tap(b.x, b.y); await p.waitForTimeout(1200); ok('chạm để mở', await p.locator('dialog[open]').count() === 1); await shot(p, 'phone-open')
  const n0 = await p.locator('.info h2').textContent(), wide = () => p.locator('.photo[data-i] .mount, .photo').evaluateAll(l => Math.max(...l.filter(e => e.style.opacity !== '0').map(e => e.getBoundingClientRect().width)))
  const w1 = await wide(); await T('touchStart', [170, 300], [220, 300]); for (let i = 1; i < 10; i++) { await T('touchMove', [170 - i * 9, 300], [220 + i * 9, 300]); await p.waitForTimeout(12) } await shot(p, 'phone-zoom'); await T('touchEnd'); await p.waitForTimeout(500)
  const w2 = await p.locator('.photo').evaluateAll(l => Math.max(...l.map(e => e.getBoundingClientRect().width))); ok('chụm hai ngón thì phóng to, không nhảy tấm', w2 > w1 * 2 && await p.locator('.info h2').textContent() === n0, [w1, w2].join())
  await T('touchStart', [250, 300]); for (let i = 1; i < 8; i++) { await T('touchMove', [250 - i * 20, 300]); await p.waitForTimeout(12) } await T('touchEnd'); await p.waitForTimeout(400); ok('đang phóng to thì kéo ảnh, không đổi tấm', await p.locator('.viewer.zoomed').count() === 1 && await p.locator('.info h2').textContent() === n0)
  await p.touchscreen.tap(200, 300); await p.touchscreen.tap(200, 300); await p.waitForTimeout(900); ok('chạm đúp thì thu lại', await p.locator('.viewer.zoomed').count() === 0)
  await T('touchStart', [300, 300]); for (let i = 1; i < 8; i++) { await T('touchMove', [300 - i * 25, 300]); await p.waitForTimeout(12) } await T('touchEnd'); await p.waitForTimeout(900)
  ok('vuốt ngang sang tấm sau', await p.locator('.info h2').textContent() !== n0)
  await T('touchStart', [200, 260]); for (let i = 1; i < 8; i++) { await T('touchMove', [205, 260 + i * 28]); await p.waitForTimeout(12) } await shot(p, 'phone-drag'); await T('touchEnd'); await p.waitForTimeout(1300)
  ok('kéo xuống để đóng', await p.locator('dialog[open]').count() === 0)
  ok('không tràn ngang', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await p.context().close()
}
{ // Dự phòng CSS và giảm chuyển động
  const p = await page(D, '?loupe=css'); const a = await mid(p, 5); await p.mouse.move(a.x, a.y, { steps: 5 }); await p.waitForTimeout(900)
  ok('kính CSS', (await lens(p)).on && await p.locator('.lens-world .slide').count() > 0); await shot(p, 'css'); await p.context().close()
  const q = await page({ ...D, reducedMotion: 'reduce' }, '?loupe=gl'), b = await mid(q, 5); await q.mouse.click(b.x, b.y); await q.waitForTimeout(350)
  ok('giảm chuyển động: vẫn mở', await q.locator('dialog[open]').count() === 1); await q.keyboard.press('Escape'); await q.waitForTimeout(350); ok('giảm chuyển động: vẫn đóng', await q.locator('dialog[open]').count() === 0); await q.context().close()
}
{ // Tốc độ, CPU chậm 4 lần
  const p = await page(M, '?loupe=gl'), cdp = await p.context().newCDPSession(p)
  console.log('GPU:', await p.evaluate(() => { const g = document.createElement('canvas').getContext('webgl2'); return g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL) }))
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
  const run = p.evaluate(() => new Promise((r) => { const f = []; let l = performance.now(); const t = (n) => { f.push(n - l); l = n; f.length < 150 ? requestAnimationFrame(t) : r(f.slice(5).sort((a, b) => a - b)) }; requestAnimationFrame(t) }))
  const T = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) })
  await T('touchStart', [100, 400]); await p.waitForTimeout(350); for (let i = 0; i < 90; i++) { await T('touchMove', [195 + 120 * Math.sin(i / 8), 420 + 100 * Math.cos(i / 11)]); await p.waitForTimeout(8) } await T('touchEnd')
  const f = await run; console.log(`rê kính, CPU chậm 4 lần: trung vị ${f[f.length >> 1].toFixed(1)}ms, p95 ${f[Math.floor(f.length * .95)].toFixed(1)}ms`)
  await p.context().close()
}
await browser.close()
console.log(bad ? `${bad} mục hỏng` : 'Tất cả đạt'); process.exitCode = bad ? 1 : 0
