// Dọn dẹp mỗi 6 giờ khi máy chủ đang chạy
export default defineNitroPlugin((app) => {
  if (import.meta.dev || !process.env.SUPABASE_URL) return
  const run = () => sweep().catch(e => console.error('[sweep]', (e as Error).message))
  const first = setTimeout(run, 60e3), every = setInterval(run, 6 * 3600e3)
  app.hooks.hook('close', () => { clearTimeout(first); clearInterval(every) })
})
