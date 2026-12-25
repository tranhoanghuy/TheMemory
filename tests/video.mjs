// Video nằm lẫn với ảnh của cùng chuyến. Cần bản build đang chạy ở 4311 với .env.local.
import { randomBytes } from 'node:crypto'
import { chromium } from 'playwright-core'
import sharp from 'sharp'

const U = process.env.URL ?? 'http://localhost:4311', OUT = process.argv[2]
const browser = await chromium.launch({ channel: process.platform === 'win32' ? 'msedge' : 'chrome' })
let bad = 0
const ok = (name, pass, extra = '') => { if (!pass) bad++; console.log(`${pass ? 'ĐẠT ' : 'HỎNG'} ${name} ${pass ? '' : extra}`) }
const shot = (p, name) => OUT && p.screenshot({ path: `${OUT}/${name}.png` })
const btn = (p, name) => p.getByRole('button', { name, exact: true })
const p = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'light' })).newPage()
p.on('pageerror', e => ok('lỗi JS', false, e.message))
await p.addInitScript(() => { localStorage.setItem('intro', '1'); localStorage.setItem('soi', '1') })
await p.goto(`${U}/login`); await p.waitForLoadState('networkidle')
await btn(p, 'Chưa có tài khoản, mở kho mới').click(); await p.getByLabel('Người ấy gọi bạn là gì').fill('An'); await p.getByLabel('Email').fill(`t${randomBytes(6).toString('hex')}@example.com`); await p.getByLabel('Mật khẩu').fill('mot-cau-dai-de-nho'); await btn(p, 'Mở kho kỷ niệm').click()
await p.getByText('Tấm đầu tiên của hai đứa').waitFor()
/** Quay một đoạn MP4 thật ngay trong trình duyệt, từ ảnh mẫu trôi ngang */
const clip = async (w, h, src) => Buffer.from(await p.evaluate(async ([w, h, src]) => {
  const img = new Image(); img.src = src; await img.decode()
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = c.getContext('2d'); let t = 0
  const draw = () => { const k = Math.max(w / img.width, h / img.height) * 1.5; g.drawImage(img, -(t % 300) * (img.width * k - w) / 300, 0, img.width * k, img.height * k); t += 4 }
  const id = setInterval(draw, 33), rec = new MediaRecorder(c.captureStream(30), { mimeType: ['video/mp4;codecs=avc1.42001f', 'video/mp4;codecs=vp9', 'video/mp4'].find(m => MediaRecorder.isTypeSupported(m)) }), parts = []
  rec.ondataavailable = e => parts.push(e.data); const end = new Promise(r => rec.onstop = r); rec.start(); await new Promise(r => setTimeout(r, 2500)); rec.stop(); await end; clearInterval(id)
  let s = ''; for (const b of new Uint8Array(await new Blob(parts).arrayBuffer())) s += String.fromCharCode(b)
  return btoa(s)
}, [w, h, src]), 'base64')
const now = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10).replaceAll('-', ':')
const photo = async (i, d) => ({ name: `IMG_${i}.jpg`, mimeType: 'image/jpeg', buffer: await sharp(`public/samples/0${i}-sm.webp`).withExif({ IFD2: { DateTimeOriginal: d } }).jpeg().toBuffer() })
const wide = await clip(960, 540, '/samples/01-hi.webp'), tall = await clip(540, 960, '/samples/10-hi.webp')
await p.locator('input[type=file]').first().setInputFiles([await photo(2, `${now} 00:10:00`), await photo(3, `${now} 00:20:00`), await photo(5, `${now} 00:30:00`), { name: 'doc.mp4', mimeType: 'video/mp4', buffer: tall }, { name: 'ngang.mp4', mimeType: 'video/mp4', buffer: wide }, { name: 'hong.mp4', mimeType: 'video/mp4', buffer: wide.subarray(0, 60) }])
await p.waitForFunction(() => /^Đã thêm/.test(document.querySelector('.tray h2')?.textContent ?? ''), null, { timeout: 60e3 }); await p.waitForTimeout(1200); await btn(p, 'Mở khay').click(); await p.locator('.tray li').first().waitFor(); await p.waitForTimeout(300)
const tray = await p.locator('.tray').innerText(); ok('nhận video, tệp hỏng báo riêng', tray.includes('Đã thêm 5 tấm') && tray.includes('Tệp video bị hỏng'), tray.replaceAll('\n', ' | ')); await shot(p, 'v-khay'); await btn(p, 'Dọn khay').click()
ok('video và ảnh cùng một cuộn', /3 ảnh, 2 video/.test(await p.locator('.title p').innerText()), await p.locator('.title p').innerText()); await p.waitForTimeout(500); await shot(p, 'v-ban')
const v = p.locator('.world .slide[aria-label*="Video"]').first(), b = await v.boundingBox(); await p.mouse.move(b.x + 40, b.y + 40); await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 5 }); await p.waitForTimeout(900); await shot(p, 'v-kinh')
await p.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await p.locator('.viewer video').waitFor(); await p.waitForTimeout(1300)
const st = await p.locator('.viewer video').evaluate(async (e) => { const idle = e.paused; e.muted = true; await e.play(); await new Promise(r => setTimeout(r, 900)); return { idle, t: e.currentTime, w: e.videoWidth } })
ok('video không tự phát, bấm thì chạy', st.idle && st.t > 0.3 && st.w > 0, JSON.stringify(st)); await shot(p, 'v-xem')
// Video quay dọc: vừa khung, nút phát bấm được, ở cả hai cỡ màn
const inside = async (x, name) => { let tall = null; for (let i = 0; i < 6 && !tall; i++) { const v = x.locator('.viewer video'); if (await v.count()) { await x.waitForTimeout(500); const r = await v.evaluate((e) => { const b = e.getBoundingClientRect(), s = document.querySelector('.stage').getBoundingClientRect(); return { doc: e.videoHeight > e.videoWidth && Math.abs(b.width / b.height - e.videoWidth / e.videoHeight) < .02, du: b.top - s.top, dd: s.bottom - b.bottom, tren: document.elementFromPoint(b.left + 30, b.bottom - 24) === e } }); if (r.doc) tall = r } if (!tall) { await btn(x, 'Tấm sau').click().catch(() => {}); await x.waitForTimeout(900) } } ok(name, tall && tall.du >= -1 && tall.dd >= -1 && tall.tren, JSON.stringify(tall)) }
const seek = async (x) => { await x.goto(U); await x.locator('.world .slide').first().waitFor(); await x.waitForTimeout(1200); await x.locator('.world .slide').first().focus(); await x.keyboard.press('Enter'); await x.locator('.viewer[open]').waitFor(); await x.waitForTimeout(1200) }
await seek(p); await inside(p, 'video dọc vừa khung trên máy tính'); await shot(p, 'v-doc')
const m = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, storageState: await p.context().storageState() })).newPage(); await seek(m); await inside(m, 'video dọc vừa khung trên điện thoại'); await shot(m, 'm-doc')
await p.goto(`${U}/kho?tim=video`); await p.getByText('2 tấm khớp').waitFor(); await p.waitForTimeout(700); ok('gõ "video" là lọc ra', await p.locator('.tile').count() === 2); await shot(p, 'v-kho')
await browser.close(); console.log(bad ? `${bad} mục hỏng` : 'Tất cả đạt'); process.exitCode = bad ? 1 : 0
