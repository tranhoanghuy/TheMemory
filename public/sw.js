// Ba việc: mở được trang xem ngoại tuyến, nhận ảnh từ nút Chia sẻ của Android, giữ sẵn mã giao diện.
// Không giữ trang hay dữ liệu riêng nào ở đây; kỷ niệm mở gần đây do trang tự cất trong ngăn "recent".
const SHELL = `shell-${new URL(location.href).searchParams.get('v')}`

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(SHELL), page = await fetch('/offline', { credentials: 'omit' })
    if (!page.ok) throw new Error('offline')
    const files = new Set([...(await page.clone().text()).matchAll(/\/_nuxt\/[\w./-]+\.(?:js|css|woff2)/g)].map(m => m[0]))
    await c.put('/offline', page); await c.addAll([...files])
    await self.skipWaiting()
  })())
})
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('shell-') && k !== SHELL) await caches.delete(k)
    await self.clients.claim()
  })())
})
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url)
  if (u.origin !== location.origin) return
  if (e.request.method === 'POST' && u.pathname === '/nhan-anh') return e.respondWith(receive(e.request))
  if (e.request.method !== 'GET') return
  if (e.request.mode === 'navigate') e.respondWith(fetch(e.request).catch(async () => u.pathname === '/offline' ? (await caches.match('/offline')) ?? Response.error() : Response.redirect('/offline', 302)))
  else if (u.pathname.startsWith('/_nuxt/') && !u.pathname.startsWith('/_nuxt/builds/')) e.respondWith(asset(e.request))
})
/** Tên tệp có mã băm nên giữ mãi được */
async function asset(req) {
  const hit = await caches.match(req)
  if (hit) return hit
  const r = await fetch(req)
  if (r.ok) (await caches.open(SHELL)).put(req, r.clone()).catch(() => {})
  return r
}
/** Cất tệp lại, trang mở ra sẽ đưa vào hàng tải lên */
async function receive(req) {
  const files = (await req.formData()).getAll('files').filter(f => f instanceof File), c = await caches.open('inbox')
  await Promise.all(files.map((f, i) => c.put(`/inbox/${Date.now()}-${i}`, new Response(f, { headers: { 'x-name': encodeURIComponent(f.name || 'anh'), 'x-at': String(f.lastModified) } }))))
  return Response.redirect('/', 303)
}
