import type { DuplicateTicket, UploadResult, UploadTicket } from '#shared/types/api'
import { isVideo, MAX_IMAGE, MAX_VIDEO, sniff } from '#shared/utils/limits'

export type JobState = 'waiting' | 'sending' | 'offline' | 'developing' | 'done' | 'duplicate' | 'failed'
export interface Job {
  key: string, name: string, size: number, state: JobState
  /** Số byte đã nằm trong kho */
  sent: number, safe: number
  preview: string | null, error: string | null, canRetry: boolean, id: string | null, reelId: string | null
}
class Stop extends Error {}

const PARALLEL = 3
const jobs = ref<Job[]>([])
const files = new Map<string, Item>()
/** Quá mức này thì không chép tệp vào trình duyệt; mở lại web thì chọn lại, tấm đã xong tự được bỏ qua */
const KEEP = 300
const paused = ref(false)
const live = new Map<string, AbortController>()
/** Số ZIP, thư mục đang đọc mục lục, và số tệp trong đó không phải ảnh hay video */
const reading = ref(0), skipped = ref(0)
const arrivals = ref(0) // tăng mỗi khi có tấm mới vào kho
const keepAwake = ref(false)
let lock: WakeLockSentinel | null = null
let ready = false

const open_ = (j: Job) => ['waiting', 'sending', 'offline', 'developing'].includes(j.state)
const active = computed(() => jobs.value.filter(open_).length)
export const percent = (j: Job) => j.state === 'done' ? 100 : Math.floor(j.sent / j.size * 100)

async function awake() {
  if (!active.value) { await lock?.release().catch(() => {}); lock = null; keepAwake.value = false; return }
  if (lock || document.visibilityState !== 'visible') return
  try {
    lock = await navigator.wakeLock.request('screen')
    keepAwake.value = true
    lock.addEventListener('release', () => { lock = null; keepAwake.value = false })
  }
  catch { keepAwake.value = false }
}
function setup() {
  if (ready) return
  ready = true
  addEventListener('online', pump)
  document.addEventListener('visibilitychange', () => { void awake(); pump() })
}

async function preview(file: Blob) {
  try {
    const b = await createImageBitmap(file, { resizeWidth: 360, resizeQuality: 'medium' }), c = document.createElement('canvas')
    c.width = b.width; c.height = b.height
    c.getContext('2d')!.drawImage(b, 0, 0); b.close()
    const blob = await new Promise<Blob | null>(r => c.toBlob(r, 'image/jpeg', 0.8))
    return blob && URL.createObjectURL(blob)
  }
  catch { return null } // HEIC trên máy không đọc được: hiện khung phim chưa tráng
}
/** Ba khung hình rải đều trong video. Máy không giải mã được thì trả về rỗng, video vẫn vào kho. */
async function videoFrames(file: Blob): Promise<string[]> {
  const v = document.createElement('video'), src = URL.createObjectURL(file), out: string[] = []
  const wait = (ev: string) => new Promise<void>((ok, no) => { const t = setTimeout(() => no(new Error('slow')), 8000); v.addEventListener(ev, () => { clearTimeout(t); ok() }, { once: true }); v.addEventListener('error', () => { clearTimeout(t); no(new Error('decode')) }, { once: true }) })
  try {
    v.muted = true; v.playsInline = true; v.preload = 'auto'
    const ready = wait('loadeddata'); v.src = src; v.load(); await ready
    const k = Math.min(1, 800 / Math.max(v.videoWidth, v.videoHeight)), c = document.createElement('canvas')
    if (!v.videoWidth) return []
    c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k)
    for (const at of [0.08, 0.5, 0.9]) {
      const seek = wait('seeked'); v.currentTime = (Number.isFinite(v.duration) ? v.duration : 1) * at; await seek
      c.getContext('2d')!.drawImage(v, 0, 0, c.width, c.height)
      out.push(c.toDataURL('image/jpeg', 0.82).split(',')[1]!)
    }
  }
  catch { /* giữ những khung đã chụp được */ }
  finally { v.removeAttribute('src'); v.load(); URL.revokeObjectURL(src) }
  return out
}
async function sha256(file: Blob) {
  if (!crypto.subtle) return undefined // chỉ có trên HTTPS và localhost; máy chủ vẫn tự kiểm tra trùng
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer()))].map(v => v.toString(16).padStart(2, '0')).join('')
}
/** Gửi một phần thẳng tới kho. Quá 30 giây không nhúc nhích thì coi như mất mạng. */
const putPart = (url: string, body: Blob, signal: AbortSignal, onProgress: (n: number) => void) => new Promise<void>((ok, no) => {
  const x = new XMLHttpRequest()
  let timer = 0
  const stall = () => { clearTimeout(timer); timer = window.setTimeout(() => x.abort(), 30e3) }
  const stop = () => x.abort()
  signal.addEventListener('abort', stop, { once: true })
  x.upload.onprogress = (e) => { stall(); onProgress(e.loaded) }
  x.onloadend = () => { clearTimeout(timer); signal.removeEventListener('abort', stop); x.status >= 200 && x.status < 300 ? ok() : no(new Error(`part ${x.status}`)) }
  x.open('PUT', url); stall(); x.send(body)
})
/** Đợi hết giờ, hoặc có mạng lại thì đi luôn */
const rest = (ms: number, signal: AbortSignal) => new Promise<void>((ok) => {
  const go = () => { clearTimeout(t); removeEventListener('online', go); signal.removeEventListener('abort', go); ok() }
  const t = setTimeout(go, ms)
  addEventListener('online', go); signal.addEventListener('abort', go)
})

async function send(j: Job, file: Blob, hash: string | undefined, extra: { frames?: string[], hint?: Hint }, signal: AbortSignal): Promise<UploadResult | DuplicateTicket> {
  const t = await $fetch<UploadTicket | DuplicateTicket>('/api/uploads', { method: 'POST', body: { name: j.name.slice(-255), size: file.size, key: hash ?? j.key, sha256: hash }, signal, retry: 0 })
  if (t.duplicateOf !== undefined) return t
  j.id = t.id
  const count = Math.ceil(file.size / t.partSize), size = (n: number) => Math.min(t.partSize, file.size - (n - 1) * t.partSize)
  let base = t.done.reduce((a, n) => a + size(n), 0)
  j.sent = j.safe = base; j.state = 'sending'
  for (let n = 1; n <= count; n++) {
    if (t.done.includes(n)) continue
    const { urls } = await $fetch<{ urls: string[] }>(`/api/uploads/${t.id}/parts`, { method: 'POST', body: { parts: [n] }, signal, retry: 0 })
    await putPart(urls[0]!, file.slice((n - 1) * t.partSize, n * t.partSize), signal, (v) => { j.sent = base + Math.min(v, size(n)) })
    base += size(n); j.sent = j.safe = base
  }
  j.state = 'developing'
  return $fetch<UploadResult>(`/api/uploads/${t.id}/complete`, { method: 'POST', body: { ...extra, tz: Intl.DateTimeFormat().resolvedOptions().timeZone }, signal, retry: 0 })
}

async function work(j: Job) {
  const item = files.get(j.key)!, stop = new AbortController(), signal = stop.signal
  live.set(j.key, stop)
  try {
    if (item.size > MAX_VIDEO) throw new Stop('too_big') // xem trước khi lấy ra khỏi ZIP
    let file: Blob
    try { file = await item.get() } catch { throw new Stop('gone') }
    const head = new Uint8Array(await file.slice(0, 16).arrayBuffer())
    const mime = sniff(head), video = isVideo(mime)
    if (!mime) throw new Stop('bad_type')
    if (file.size > (video ? MAX_VIDEO : MAX_IMAGE)) throw new Stop('too_big')
    file = file.slice(0, file.size, mime)
    const hint = await item.hint?.().catch(() => undefined)
    const frames = video ? await videoFrames(file) : undefined
    j.preview ??= video ? frames![0] ? `data:image/jpeg;base64,${frames![0]}` : null : await preview(file)
    const hash = file.size > MAX_IMAGE ? undefined : await sha256(file) // tệp lớn thì để máy chủ băm, khỏi đọc cả vào bộ nhớ
    for (let tries = 0; ; tries++) {
      try {
        if (!navigator.onLine) throw new Error('offline')
        const r = await send(j, file, hash, { frames, hint }, signal)
        if (r.duplicateOf !== undefined || !('memory' in r)) { j.state = 'duplicate'; j.id = r.duplicateOf ?? null }
        else { j.state = 'done'; j.id = r.memory!.id; j.reelId = r.reelId ?? null; arrivals.value++ }
        break
      }
      catch (e) {
        if (signal.aborted) return
        const code = codeOf(e), status = (e as { status?: number }).status ?? 0
        if (code && status < 500 && !['incomplete', 'already_sent'].includes(code)) throw new Stop(code)
        if (tries >= 7 && navigator.onLine) throw new Stop(code ?? 'network')
        j.state = 'offline'; j.sent = j.safe // phần đang gửi dở chưa được kho xác nhận
        await rest(Math.min(30e3, 1000 * 2 ** tries) * (0.7 + Math.random() * 0.6), signal)
        if (signal.aborted) return
        if (!navigator.onLine) tries = Math.min(tries, 3)
      }
    }
    await forgetFile(j.key); files.delete(j.key)
    if (jobs.value.length > KEEP && j.preview) { URL.revokeObjectURL(j.preview); j.preview = null } // hàng nghìn tấm thì không giữ hình nhỏ
  }
  catch (e) {
    const code = e instanceof Stop ? e.message : 'unknown'
    j.state = 'failed'
    j.error = messages[code] ?? 'Mạng chập chờn nên chưa gửi được.'
    j.canRetry = !['bad_video', 'bad_type', 'too_big', 'bad_image'].includes(code)
    if (!j.canRetry) await forgetFile(j.key)
  }
  finally { live.delete(j.key); pump() }
}
function pump() {
  void awake()
  while (!paused.value && live.size < PARALLEL) {
    const j = jobs.value.find(v => v.state === 'waiting' && !live.has(v.key))
    if (!j) return
    j.state = 'sending'
    void work(j)
  }
}

export function useUploads() {
  const push = (item: Item) => {
    const key = item.key
    const old = jobs.value.find(j => j.key === key)
    if (old && (open_(old) || old.state === 'done')) return
    if (old) jobs.value.splice(jobs.value.indexOf(old), 1)
    files.set(key, item)
    jobs.value.push({ key, name: item.name || 'Ảnh vừa dán', size: item.size || 1, state: 'waiting', sent: 0, safe: 0, preview: null, error: null, canRetry: true, id: null, reelId: null })
  }
  return {
    jobs, active, arrivals, keepAwake, paused, reading, skipped,
    async add(list: Iterable<File | Loose>) {
      setup()
      const who = useMe().value?.email ?? ''
      reading.value++
      try {
        const got = await gather([...list].map(f => f instanceof File ? { file: f, path: f.webkitRelativePath || f.name } : f))
        for (const i of got.items) push(i)
        for (const f of got.broken) jobs.value.push({ key: `zip|${f.name}|${f.size}|${Date.now()}`, name: f.name, size: f.size || 1, state: 'failed', sent: 0, safe: 0, preview: null, error: messages.bad_zip!, canRetry: false, id: null, reelId: null })
        skipped.value += got.skipped
        const loose = got.items.filter(i => i.file)
        if (loose.length <= KEEP) for (const i of loose) void (async () => { const hint = await i.hint?.().catch(() => undefined); if (files.has(i.key)) await keepFile({ key: i.key, who, file: i.file!, at: Date.now(), hint }) })()
      }
      finally { reading.value-- }
      pump()
    },
    /** Tấm đang gửi dở quay về hàng chờ; phần đã lên kho không phải gửi lại */
    pause() {
      paused.value = true
      for (const j of jobs.value) if (live.has(j.key)) { j.state = 'waiting'; j.sent = j.safe; live.get(j.key)!.abort() }
    },
    resume() { paused.value = false; pump() },
    retryAll() { for (const j of jobs.value) if (j.state === 'failed' && j.canRetry) { j.state = 'waiting'; j.error = null } pump() },
    /** Mở lại web: tải tiếp những tệp còn dở của đúng người này */
    async restore() {
      setup()
      const who = useMe().value?.email
      for (const k of await keptFiles()) {
        if (k.who === who) push({ key: k.key, name: k.file.name, path: k.file.name, size: k.file.size, file: k.file, get: async () => k.file, hint: k.hint && (async () => k.hint) })
        else await forgetFile(k.key)
      }
      pump()
    },
    retry(j: Job) { j.state = 'waiting'; j.error = null; pump() },
    async drop(j: Job) {
      live.get(j.key)?.abort()
      jobs.value.splice(jobs.value.indexOf(j), 1)
      files.delete(j.key)
      if (j.preview) URL.revokeObjectURL(j.preview)
      await forgetFile(j.key)
      if (j.id && j.state !== 'done' && j.state !== 'duplicate') await $fetch(`/api/uploads/${j.id}`, { method: 'DELETE' }).catch(() => {})
      pump()
    },
    clear() {
      for (const j of jobs.value) if (!open_(j) && j.preview) URL.revokeObjectURL(j.preview)
      jobs.value = jobs.value.filter(open_); skipped.value = 0
    },
    async stopAll() {
      for (const c of live.values()) c.abort()
      jobs.value = []; files.clear(); paused.value = false
      await Promise.all([forgetAll(), forgetRecent()])
    },
  }
}
