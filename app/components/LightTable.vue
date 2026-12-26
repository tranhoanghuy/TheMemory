<script setup lang="ts">
import { animate, motionValue } from 'motion-v'
import type { LensSlide, LoupeGL } from '~/utils/loupe-gl'

const props = defineProps<{ items: Slide[], storeKey: string, inset?: number, phone?: boolean, title: string, subtitle: string, together?: string, hidden: string | null, arranging: boolean, theme: 'light' | 'dark', quiet: boolean, waiting?: boolean }>()
const emit = defineEmits<{ open: [id: string], zoom: [z: number], soi: [] }>()

const root = useTemplateRef<HTMLElement>('root')
const world = useTemplateRef<HTMLElement>('world')
const lens = useTemplateRef<HTMLElement>('lens')
const lensWorld = useTemplateRef<HTMLElement>('lensWorld')

/* ---------- bố cục ---------- */
const mm = ref(props.phone ? 3.3 : 4)
const cols = ref(props.phone ? 2 : props.items.length <= 8 ? 4 : 6)
// Bày sẵn từ máy chủ, để mạng chậm vẫn thấy tên cuộn và phim trong lúc chờ mã chạy
const layout = shallowRef<Layout>(layoutReel(props.items.length, cols.value, mm.value, (props.phone ? props.subtitle.split('\n').length : 1) + (props.together ? 1 : 0)))
const spots = ref<Spot[]>(layout.value.spots.map(s => ({ ...s })))
const inView = ref(new Set(props.items.slice(0, props.phone ? 6 : 16).keys()))
const ready = ref(false)
const served = import.meta.server || useNuxtApp().isHydrating
const view = { w: 0, h: 0, nav: 0 }
/** Tên cuộn dài thì cắt cho vừa bề ngang; kính lúp vẽ cùng dòng chữ này */
const heading = computed(() => {
  const max = Math.floor(layout.value.title.w / (TITLE_PX.size * 0.6))
  return props.title.length > max ? `${props.title.slice(0, max - 1).trimEnd()}…` : props.title
})
/** Điện thoại: khung mỏng, chữ ngắn mà to, dòng phụ tách làm hai */
const big = computed(() => cols.value === 2)
const lines = computed(() => [...big.value ? props.subtitle.split('\n') : [props.subtitle.replace('\n', ', ')], ...props.together ? [props.together] : []])
const half = computed(() => MOUNT * mm.value / 2)
const pad = () => view.w < 760 ? { top: 60 + (props.inset ?? 0), bottom: (props.arranging ? 76 : 16) + view.nav, side: 4 } : { top: 76 + (props.inset ?? 0), bottom: 20, side: 24 }
/** Chạy ngay khi HTML tới, trước Vue: đặt bàn đúng chỗ như home() rồi cho hiện. Ghi vào biến CSS ở khung ngoài, không ghi lên style của .world: style đó là của Vue, đụng vào trước khi Vue nhận trang là lệch hydration. Bàn đã xếp tay hoặc cỡ màn hình khác dự đoán thì để Vue bày. */
const early = `(function(w){var n=${props.items.length},c=${cols.value},v=innerWidth,k=v<760?2:v<1180||n<=8?4:6;try{if(k!==c||localStorage.getItem(${JSON.stringify(`spots:${props.storeKey}:${cols.value}`).replace(/</g, '\\u003c')}))return}catch(e){return}var s=v<760?4:24,W=${layout.value.w},z=Math.min(n<=8?1.45:1.15,(v-2*s)/W);var r=w.parentNode.style;r.setProperty('--at','translate3d('+(v-W*z)/2+'px,'+((v<760?60:76)+${props.inset ?? 0})+'px,0) scale('+z+')');r.setProperty('--seen','visible')})(document.currentScript.previousElementSibling)`
const store = () => `spots:${props.storeKey}:${cols.value}`

let cam: Cam = { x: 0, y: 0, z: 1 }
let reduced = false
let springs = { loupe: parseSpring(''), place: parseSpring(''), lift: parseSpring('') }
let lensPx = 232, lensLift = 0, lensZoom = 2.4, glide = 0.325

function readTokens() {
  const s = getComputedStyle(document.documentElement), n = (k: string) => Number.parseFloat(s.getPropertyValue(k))
  springs = { loupe: parseSpring(s.getPropertyValue('--spring-loupe')), place: parseSpring(s.getPropertyValue('--spring-place')), lift: parseSpring(s.getPropertyValue('--spring-lift')) }
  lensPx = n('--loupe-size'); lensLift = n('--loupe-lift'); lensZoom = n('--loupe-zoom'); glide = n('--glide') / 1000
}

function measure() {
  const r = root.value!.getBoundingClientRect()
  if (!r.width) return
  const first = !ready.value, oldCols = cols.value
  view.w = r.width; view.h = r.height; view.nav = document.querySelector<HTMLElement>('.main-nav')?.offsetHeight ?? 0
  cols.value = view.w < 760 ? 2 : view.w < 1180 || props.items.length <= 8 ? 4 : 6
  mm.value = view.w < 760 ? 3.3 : 4
  if (first || oldCols !== cols.value) {
    lay()
    setCam(home())
  }
  else setCam(cam)
  ready.value = true
  root.value!.style.removeProperty('--at'); root.value!.style.removeProperty('--seen')
}
function lay() {
  cols.value = view.w < 760 ? 2 : view.w < 1180 || props.items.length <= 8 ? 4 : 6
  layout.value = layoutReel(props.items.length, cols.value, mm.value, lines.value.length)
  spots.value = saved() ?? layout.value.spots.map(s => ({ ...s }))
}
function saved(): Spot[] | null {
  try {
    const v = JSON.parse(localStorage.getItem(store()) ?? 'null') as Record<string, Spot> | null
    // Thiếu hay thừa tấm thì bày lại từ đầu, tránh chồng phim lên nhau
    return v && Object.keys(v).length === props.items.length && props.items.every(m => v[m.id]) ? props.items.map(m => v[m.id]!) : null
  }
  catch { return null }
}
function save() { try { localStorage.setItem(store(), JSON.stringify(Object.fromEntries(props.items.map((m, i) => [m.id, spots.value[i]])))) } catch { /* hết chỗ */ } }

/* ---------- camera ---------- */
const minZ = () => Math.min(0.9, (view.w - 2 * pad().side) / layout.value.w, (view.h - pad().top - pad().bottom) / layout.value.h)
const maxZ = 3
function home(): Cam {
  const z = Math.min(props.items.length <= 8 ? 1.45 : 1.15, (view.w - 2 * pad().side) / layout.value.w)
  return { x: 0, y: pad().top, z }
}
function setCam(c: Cam) {
  cam = clampCam({ ...c, z: clamp(c.z, minZ(), maxZ) }, layout.value, view, pad())
  world.value!.style.transform = `translate3d(${cam.x}px,${cam.y}px,0) scale(${cam.z})`
  world.value!.toggleAttribute('data-far', !big.value && 2.5 * mm.value * cam.z < 11) // thu nhỏ tới mức không đọc nổi thì bỏ dòng ngày, nơi chụp; kính lúp vẫn đọc được
  emit('zoom', cam.z)
  cull()
  wake()
}
/** Chỉ vẽ tấm nằm trong khung nhìn. Nút bấm vẫn còn trong DOM cho bàn phím và trình đọc màn hình. */
function cull() {
  const m = half.value * 1.5 * cam.z, next = new Set<number>()
  spots.value.forEach((s, i) => {
    const p = toScreen(cam, s.x, s.y)
    if (p.x > -m && p.x < view.w + m && p.y > -m && p.y < view.h + m) next.add(i)
  })
  if (next.size !== inView.value.size || [...next].some(i => !inView.value.has(i))) inView.value = next
}
const flight = motionValue(0)
let flying: { stop: () => void } | null = null
function fly(to: Cam, done?: () => void) {
  halt()
  const goal = clampCam({ ...to, z: clamp(to.z, minZ(), maxZ) }, layout.value, view, pad())
  if (reduced) { setCam(goal); done?.(); return }
  const from = { ...cam }
  flight.jump(0)
  flying = animate(flight, 1, {
    type: 'spring', ...springs.lift, restDelta: 0.0005,
    onUpdate: t => setCam({ x: lerp(from.x, goal.x, t), y: lerp(from.y, goal.y, t), z: lerp(from.z, goal.z, t) }),
    onComplete: () => { flying = null; done?.() },
  })
}
let glideRaf = 0
function halt() { flying?.stop(); flying = null; cancelAnimationFrame(glideRaf) }
function coast(vx: number, vy: number) {
  if (reduced || Math.hypot(vx, vy) < 60) return
  let last = performance.now()
  const tick = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now
    const k = Math.exp(-dt / glide)
    const before = cam
    setCam({ ...cam, x: cam.x + vx * dt, y: cam.y + vy * dt })
    vx *= k; vy *= k
    if (Math.hypot(vx, vy) > 12 && (before.x !== cam.x || before.y !== cam.y)) glideRaf = requestAnimationFrame(tick)
  }
  glideRaf = requestAnimationFrame(tick)
}
function reveal(i: number) {
  const s = spots.value[i]!, p = toScreen(cam, s.x, s.y), m = half.value * cam.z * 1.1, pd = pad()
  const dx = Math.max(0, pd.side + m - p.x) - Math.max(0, p.x + m - view.w + pd.side)
  const dy = Math.max(0, pd.top + m - p.y) - Math.max(0, p.y + m - view.h + pd.bottom)
  return dx || dy ? { ...cam, x: cam.x + dx, y: cam.y + dy } : null
}

/* ---------- kính lúp ---------- */
const mode = ref<'gl' | 'css' | null>(null)
const near = ref<number[]>([])
let gl: LoupeGL | null = null
let raf = 0, lastT = 0, dirty = true
const lx: Pulse = { x: 0, v: 0 }, ly: Pulse = { x: 0, v: 0 }, ls: Pulse = { x: 0, v: 0 }
/** Kính đang ở đâu: theo con trỏ, theo ngón tay, theo tấm đang focus, hoặc cất đi */
let hold: { kind: 'mouse' | 'touch', x: number, y: number } | { kind: 'slide', i: number, dx: number, dy: number } | null = null
const slowFrames: number[] = []

const lensData = computed<LensSlide[]>(() => props.items.map((it, i) => {
  const s = spots.value[i] ?? { x: 0, y: 0, tilt: 0 }
  return { id: it.id, sm: it.sm, hi: it.hi, ...s, win: windowOf(it.w, it.h, big.value), no: String(it.no), caption: big.value ? '' : caption(it), tag: tagOf(it), big: big.value }
}))

/** Chữ đọc được bằng mắt thường; máy tính còn dòng li ti đầy đủ để soi */
const tagOf = (m: Slide) => big.value ? shortCaption(m, props.title) : m.date ? `${Number(m.date.slice(8, 10))}/${Number(m.date.slice(5, 7))}` : ''
function colors() {
  const s = getComputedStyle(document.documentElement), v = (k: string) => s.getPropertyValue(k)
  return { glass: v('--glass'), hot: v('--glass-hot'), mount: v('--mount'), edge: v('--mount-edge'), ink: v('--ink'), leak: v('--leak'), wash: v('--leak-wash') }
}
async function startLens() {
  const force = new URLSearchParams(location.search).get('loupe')
  if (force === 'css' || (force !== 'gl' && !canUseGL())) { mode.value = 'css'; document.documentElement.dataset.lite = ''; return }
  try {
    const { LoupeGL } = await import('~/utils/loupe-gl')
    await Promise.all([document.fonts.load('600 34px Archivo', 'Những'), document.fonts.load('600 34px Archivo', 'A')])
    if (!lens.value) return
    const canvas = document.createElement('canvas')
    canvas.addEventListener('webglcontextlost', () => toCss())
    gl = new LoupeGL(canvas, lensPx, Math.min(devicePixelRatio, 2), colors(), () => { dirty = true; wake() })
    lens.value.prepend(canvas)
    mode.value = 'gl'
  }
  catch { toCss() }
}
function toCss() {
  if (mode.value === 'css') return
  gl?.destroy(); gl = null
  lens.value?.querySelector('canvas')?.remove()
  mode.value = 'css'
  document.documentElement.dataset.lite = ''
}

function wake() { if (!raf && lens.value) { lastT = performance.now(); raf = requestAnimationFrame(frame) } }
/** Vị trí kính và điểm trên bàn mà kính đang soi */
function aim() {
  if (!hold) return null
  if (hold.kind === 'slide') {
    const s = spots.value[hold.i]!, p = toScreen(cam, s.x + hold.dx, s.y + hold.dy)
    return { x: p.x, y: p.y, ox: 0, oy: 0 }
  }
  if (hold.kind === 'mouse') return { x: hold.x, y: hold.y, ox: 0, oy: 0 }
  // Trên màn cảm ứng kính nằm trên ngón tay; sát mép trên thì chuyển xuống dưới
  const r = lensPx / 2, oy = hold.y - lensLift - r < 4 ? lensLift + 24 : -lensLift
  const x = clamp(hold.x, r + 6, view.w - r - 6)
  return { x, y: hold.y + oy, ox: x - hold.x, oy }
}
let offs = { x: 0, y: 0 }
let lastHit = -1
function frame(now: number) {
  const dt = Math.min(0.05, Math.max(0.001, (now - lastT) / 1000)); lastT = now
  raf = 0
  const a = aim()
  if (a) {
    if (ls.x < 0.02 && ls.v === 0) { lx.x = a.x; ly.x = a.y } // kính hiện ngay tại chỗ, không bay từ nơi khác tới
    offs = { x: a.ox, y: a.oy }
    if (reduced) { lx.x = a.x; ly.x = a.y }
    else { stepSpring(lx, a.x, springs.loupe, dt); stepSpring(ly, a.y, springs.loupe, dt) }
  }
  const at = toWorld(cam, lx.x - offs.x, ly.x - offs.y)
  lastHit = a ? hit(spots.value, at.x, at.y, half.value) : -1
  // Trên khoảng kính trống thì kính thu lại để không che bàn
  const size = !a ? 0 : hold!.kind === 'mouse' && lastHit < 0 ? 0.42 : 1
  if (reduced) { ls.x = size; ls.v = 0 }
  else stepSpring(ls, size, springs.loupe, dt)
  if (lastHit >= 0 && hold && hold.kind !== 'slide') emit('soi')

  const el = lens.value!
  el.style.transform = `translate3d(${lx.x - lensPx / 2}px,${ly.x - lensPx / 2}px,0) scale(${Math.max(0, ls.x)})`
  el.style.visibility = ls.x > 0.02 ? 'visible' : 'hidden'

  const scale = clamp(cam.z * lensZoom, 1.9, 5)
  if (ls.x > 0.02) {
    const reach = lensPx / 2 * 1.42 / scale + half.value * 1.3
    const ids: number[] = []
    spots.value.forEach((s, i) => { if (Math.abs(s.x - at.x) < reach && Math.abs(s.y - at.y) < reach && props.items[i]!.id !== props.hidden) ids.push(i) })
    if (gl) {
      gl.render(ids.map(i => lensData.value[i]!), lastHit >= 0 ? props.items[lastHit]!.id : null, { x: at.x, y: at.y, scale, mm: mm.value },
        { ...layout.value.title, lines: [heading.value, ...lines.value] })
      watchSpeed(dt)
    }
    else if (lensWorld.value) {
      if (ids.join() !== near.value.join()) near.value = ids
      lensWorld.value.style.transform = `translate(${lensPx / 2 - at.x * scale}px,${lensPx / 2 - at.y * scale}px) scale(${scale})`
    }
  }
  const still = !a ? ls.x < 0.005 : Math.abs(lx.x - a.x) + Math.abs(ly.x - a.y) < 0.1 && Math.abs(ls.x - size) < 0.002 && Math.abs(ls.v) < 0.01
  if (!a && still) { ls.x = 0; ls.v = 0; lx.v = 0; ly.v = 0; slowFrames.length = 0 }
  if (!still || dirty) { dirty = false; if (!still || a) { raf = requestAnimationFrame(frame) } }
  else slowFrames.length = 0
}
/** Máy không theo kịp thì tự chuyển sang kính CSS */
function watchSpeed(dt: number) {
  if (new URLSearchParams(location.search).get('loupe') === 'gl') return
  slowFrames.push(dt)
  if (slowFrames.length < 60) return
  const mid = [...slowFrames].sort((a, b) => a - b)[30]!
  slowFrames.length = 0
  if (mid > 0.03) toCss()
}

/* ---------- con trỏ và ngón tay ---------- */
interface Ptr { x: number, y: number, sx: number, sy: number }
const ptrs = new Map<number, Ptr>()
let gesture: 'none' | 'press' | 'pan' | 'pinch' | 'loupe' | 'move' = 'none'
let pressTimer = 0
let trail: { t: number, x: number, y: number }[] = []
let pinch = { d: 1, z: 1 }
const lifted = ref(-1)
let grab = { dx: 0, dy: 0 }
const local = (e: PointerEvent | WheelEvent) => { const r = root.value!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top } }
const under = (p: { x: number, y: number }) => { const w = toWorld(cam, p.x, p.y); return hit(spots.value, w.x, w.y, half.value) }

function down(e: PointerEvent) {
  if (e.button !== 0) return
  cancelDemo()
  halt()
  const p = local(e)
  root.value!.setPointerCapture(e.pointerId)
  ptrs.set(e.pointerId, { ...p, sx: p.x, sy: p.y })
  trail = [{ t: e.timeStamp, ...p }]
  clearTimeout(pressTimer)
  if (ptrs.size === 2) {
    const [a, b] = [...ptrs.values()] as [Ptr, Ptr]
    gesture = 'pinch'; hold = null; wake()
    pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, z: cam.z }
    return
  }
  gesture = 'press'
  if (props.arranging) return
  if (e.pointerType === 'touch') {
    pressTimer = window.setTimeout(() => {
      if (gesture !== 'press') return
      gesture = 'loupe'
      hold = { kind: 'touch', ...ptrs.get(e.pointerId)! }
      navigator.vibrate?.(8)
      wake()
    }, 260)
  }
}
function move(e: PointerEvent) {
  const p = local(e), q = ptrs.get(e.pointerId)
  if (e.pointerType !== 'touch' && !props.arranging) { cancelDemo(); hold = { kind: 'mouse', ...p }; wake() }
  if (!q) return
  const dx = p.x - q.x, dy = p.y - q.y
  if (gesture === 'pinch' && ptrs.size === 2) {
    const [a0, b0] = [...ptrs.values()] as [Ptr, Ptr], m0 = { x: (a0.x + b0.x) / 2, y: (a0.y + b0.y) / 2 }
    q.x = p.x; q.y = p.y
    const [a, b] = [...ptrs.values()] as [Ptr, Ptr], m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
    const z = clamp(pinch.z * Math.hypot(a.x - b.x, a.y - b.y) / pinch.d, minZ(), maxZ)
    setCam(zoomAt({ ...cam, x: cam.x + m.x - m0.x, y: cam.y + m.y - m0.y }, m.x, m.y, z))
    return
  }
  q.x = p.x; q.y = p.y
  if (gesture === 'press' && Math.hypot(p.x - q.sx, p.y - q.sy) > (e.pointerType === 'touch' ? 9 : 5)) {
    clearTimeout(pressTimer)
    const i = props.arranging ? under({ x: q.sx, y: q.sy }) : -1
    if (i >= 0) {
      const w = toWorld(cam, q.sx, q.sy), s = spots.value[i]!
      gesture = 'move'; lifted.value = i; grab = { dx: s.x - w.x, dy: s.y - w.y }
    }
    else gesture = 'pan'
    if (gesture === 'pan') setCam({ ...cam, x: cam.x + p.x - q.sx, y: cam.y + p.y - q.sy })
  }
  else if (gesture === 'pan') {
    setCam({ ...cam, x: cam.x + dx, y: cam.y + dy })
    trail.push({ t: e.timeStamp, ...p }); if (trail.length > 8) trail.shift()
  }
  else if (gesture === 'loupe') { hold = { kind: 'touch', ...p }; wake() }
  if (gesture === 'move') {
    const w = toWorld(cam, p.x, p.y)
    putAt(lifted.value, w.x + grab.dx, w.y + grab.dy)
  }
}
function up(e: PointerEvent) {
  const q = ptrs.get(e.pointerId)
  if (!q) return
  ptrs.delete(e.pointerId)
  clearTimeout(pressTimer)
  const was = gesture
  if (ptrs.size) { // còn một ngón sau khi chụm: tiếp tục kéo, không giật
    const r = [...ptrs.values()][0]!; r.sx = r.x; r.sy = r.y
    gesture = 'pan'; trail = []
    return
  }
  gesture = 'none'
  if (was === 'loupe') { hold = null; wake() }
  if (was === 'move') { lifted.value = -1; save(); touchDown() }
  if (was === 'pan' && trail.length > 1) {
    const recent = trail.filter(t => e.timeStamp - t.t < 90), a = recent[0], b = recent.at(-1)
    if (a && b && b.t - a.t > 8) coast((b.x - a.x) / (b.t - a.t) * 1000, (b.y - a.y) / (b.t - a.t) * 1000)
  }
  if (was !== 'press' || e.type === 'pointercancel') return
  const i = under(q)
  if (props.arranging) {
    // Cách không cần kéo: chạm để nhấc, chạm chỗ khác để đặt
    if (lifted.value >= 0) { const w = toWorld(cam, q.x, q.y); drop(lifted.value, w.x, w.y); touchDown(); lifted.value = -1 }
    else lifted.value = i
  }
  else if (i >= 0) emit('open', props.items[i]!.id)
}
function leave(e: PointerEvent) { if (e.pointerType !== 'touch' && hold?.kind === 'mouse' && !ptrs.size) { hold = null; wake() } }

function wheel(e: WheelEvent) {
  halt()
  const p = local(e), unit = e.deltaMode === 1 ? 32 : 1
  const pad = !e.ctrlKey && e.deltaMode === 0 && (e.deltaX !== 0 || Math.abs(e.deltaY) < 50 || !Number.isInteger(e.deltaY))
  if (pad) setCam({ ...cam, x: cam.x - e.deltaX, y: cam.y - e.deltaY }) // hai ngón trên trackpad
  else setCam(zoomAt(cam, p.x, p.y, clamp(cam.z * Math.exp(-e.deltaY * unit * (e.ctrlKey ? 0.01 : 0.0016)), minZ(), maxZ)))
}

/* ---------- xếp phim ---------- */
function putAt(i: number, x: number, y: number) {
  const s = spots.value[i]!, h = half.value
  s.x = clamp(x, h, layout.value.w - h); s.y = clamp(y, h, layout.value.h - h)
}
function drop(i: number, x: number, y: number) {
  const s = spots.value[i]!, from = { x: s.x, y: s.y }
  if (reduced) { putAt(i, x, y); return save() }
  animate(0, 1, { type: 'spring', ...springs.place, onUpdate: t => putAt(i, lerp(from.x, x, t), lerp(from.y, y, t)), onComplete: save })
}
/** Tay vừa đặt một tấm xuống kính */
function touchDown() { const wait = reduced ? 0 : 165; sound('glass', wait); window.setTimeout(() => buzz(8), wait) }
function resetSpots() {
  layout.value.spots.forEach((s, i) => { spots.value[i]!.tilt = s.tilt; drop(i, s.x, s.y) })
}

/* ---------- bàn phím ---------- */
const buttons = useTemplateRef<HTMLButtonElement[]>('buttons')
function key(e: KeyboardEvent, i: number) {
  const d = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[e.key]
  if (!d) return
  e.preventDefault(); e.stopPropagation()
  if (props.arranging) { const s = spots.value[i]!; putAt(i, s.x + d[0] * 16, s.y + d[1] * 16); save(); return }
  if (e.shiftKey && hold?.kind === 'slide') { // rê kính trong tấm đang chọn
    const m = half.value * 0.8
    hold.dx = clamp(hold.dx + d[0] * 14, -m, m); hold.dy = clamp(hold.dy + d[1] * 14, -m, m)
    return wake()
  }
  const n = neighbour(spots.value, i, ...d)
  if (n >= 0) buttons.value?.find(b => b.dataset.i === String(n))?.focus({ preventScroll: true })
}
function focused(e: FocusEvent, i: number) {
  if (!(e.target as HTMLElement).matches(':focus-visible')) return
  cancelDemo()
  const to = reveal(i)
  if (to) fly(to)
  if (!props.arranging) { hold = { kind: 'slide', i, dx: 0, dy: 0 }; wake() }
}
function blurred() { if (hold?.kind === 'slide') { hold = null; wake() } }
/** Enter và Space tạo click có detail = 0; click chuột đã xử lý ở up() */
function clicked(e: MouseEvent, id: string) { if (e.detail === 0 && !props.arranging) emit('open', id) }

/* ---------- lần đầu: kính tự soi thử một tấm ---------- */
let demo = 0
function cancelDemo() { if (demo) { clearTimeout(demo); demo = 0; if (hold?.kind === 'slide') hold = null } }
function showDemo() {
  if (hold || reduced) return
  const target = [...inView.value].find((i) => { const p = toScreen(cam, spots.value[i]!.x, spots.value[i]!.y); return p.y > view.h * 0.3 && p.y < view.h * 0.75 }) ?? 0
  const s: { kind: 'slide', i: number, dx: number, dy: number } = { kind: 'slide', i: target, dx: -half.value * 0.5, dy: 0 }
  hold = s; wake()
  const path = [0, half.value * 0.35]
  const next = () => {
    const x = path.shift()
    if (x === undefined) { demo = 0; hold = null } else { s.dx = x; demo = window.setTimeout(next, 750) }
    wake()
  }
  demo = window.setTimeout(next, 500)
}

/* ---------- đổi cuộn, đổi ngày ---------- */
const running: Animation[] = []
let taps: (() => void)[] = []
function settle() { taps.forEach(f => f()); taps = []; running.splice(0).forEach(a => a.cancel()); root.value?.querySelectorAll('.ghost').forEach(g => g.remove()) }
/** Bản sao phim cũ trượt khỏi bàn. Gọi trước khi Vue thay phim mới. */
function slideAway(dir: number) {
  const w = world.value!, g = w.cloneNode(true) as HTMLElement
  g.querySelector('.title')?.remove() // tên cuộn đứng yên, không thành hai lớp chữ
  g.classList.add('ghost'); g.inert = true; g.setAttribute('aria-hidden', 'true')
  root.value!.insertBefore(g, w)
  const a = g.animate({ transform: [w.style.transform, `translate3d(${-dir * view.w * 0.7}px,0,0) ${w.style.transform}`], opacity: [getComputedStyle(w).opacity, '0'] }, { duration: 200, easing: 'cubic-bezier(.4,0,.9,.5)', fill: 'forwards' })
  running.push(a)
  a.onfinish = () => g.remove()
}
/** Phim mới được đặt xuống lần lượt. Chỉ là lớp vẽ: chạm vào tấm đang rơi vẫn mở được. */
function setDown(dir: number) {
  const pulse: Pulse = { x: 0, v: 0 }, frames: Keyframe[] = []
  for (let i = 0; i <= 24; i++) { frames.push({ transform: `translate(${(1 - pulse.x) * dir * 12}px,0) scale(${1 + (1 - pulse.x) * 0.17})` }); stepSpring(pulse, 1, springs.place, 0.3 / 24) }
  const seen = [...inView.value].sort((a, b) => a - b), lite = 'lite' in document.documentElement.dataset, step = lite ? 0 : Math.min(30, 140 / seen.length)
  const heard = [...new Set([0, seen.length >> 1, seen.length - 1])].filter(n => n >= 0) // nhiều nhất ba tiếng, không phải mỗi tấm một tiếng
  taps = heard.map((n, k) => sound('glass', 150 + n * step + 165, [1, 1.09, 0.93][k]))
  seen.forEach((i, n) => {
    const b = world.value!.querySelector(`[data-i="${i}"]`), delay = 150 + n * step // phim cũ đi gần hết thì phim mới mới xuống
    if (!b?.firstElementChild) return
    running.push(
      b.animate({ opacity: [0, 1] }, { duration: 90, delay, fill: 'backwards' }), b.firstElementChild.animate(frames, { duration: 300, delay, fill: 'backwards' }),
      b.animate({ opacity: [1, 0] }, { duration: 200, delay, easing: 'ease-in', fill: 'backwards', pseudoElement: '::before' }), // bóng loãng tan khi chạm kính; không phóng theo khung, nếu không sẽ hở một viền sáng
    )
  })
}

/* ---------- vòng đời ---------- */
let ro: ResizeObserver | undefined
onMounted(() => {
  const mq = matchMedia('(prefers-reduced-motion: reduce)')
  reduced = mq.matches
  mq.addEventListener('change', () => { reduced = mq.matches })
  readTokens()
  lens.value!.style.width = lens.value!.style.height = `${lensPx}px`
  ro = new ResizeObserver(measure); ro.observe(root.value!)
  measure()
  void startLens()
})
onBeforeUnmount(() => { ro?.disconnect(); cancelAnimationFrame(raf); raf = -1; halt(); settle(); clearTimeout(pressTimer); clearTimeout(demo); gl?.destroy() })
watch(() => [props.storeKey, ...props.items.map(m => m.id)], (now, old) => {
  if (!ready.value || now.join() === old.join()) return // sửa ghi chú hay khoanh yêu thích thì phim nằm yên
  const same = now[0] === old[0], left = new Set(now.slice(1))
  settle()
  const dir = String(now[0]).localeCompare(String(old[0]), 'vi', { numeric: true }) > 0 ? 1 : -1
  if (!same && !reduced) slideAway(dir)
  hold = null; lifted.value = -1; near.value = []; inView.value = new Set()
  if (same && now.length < old.length && now.slice(1).every(id => old.indexOf(id, 1) > 0)) spots.value = spots.value.filter((_, i) => left.has(old[i + 1]!)) // chỉ bớt tấm: những tấm còn lại nằm yên
  else lay()
  setCam(same ? cam : home())
  if (!same) void nextTick(() => { if (reduced) running.push(world.value!.animate({ opacity: [0, 1] }, 140)); else setDown(dir) })
})
watch(() => props.inset, () => { if (ready.value) setCam(home()) })
watch(() => props.theme, async () => { await nextTick(); gl?.setTheme(colors()); dirty = true; wake() })
watch(() => props.arranging, () => { hold = null; lifted.value = -1; wake() })
watch(() => props.quiet, (q) => { if (q) { hold = null; wake() } })
watch(() => props.hidden, () => { dirty = true; wake() })

defineExpose({
  zoomBy: (k: number) => fly(zoomAt(cam, view.w / 2, view.h / 2, clamp(cam.z * k, minZ(), maxZ))),
  fitAll: () => fly({ x: 0, y: 0, z: minZ() }),
  resetSpots, showDemo,
  /** Đưa tấm vào khung nhìn ngay, rồi trả về hình học của nó trên màn hình */
  origin(id: string) {
    const i = props.items.findIndex(m => m.id === id)
    if (i < 0) return null
    const to = reveal(i)
    if (to) { halt(); setCam(to) }
    const s = spots.value[i]!, r = root.value!.getBoundingClientRect(), p = toScreen(cam, s.x, s.y), k = mm.value * cam.z
    const w = windowOf(props.items[i]!.w, props.items[i]!.h, big.value)
    return { cx: p.x + r.left, cy: p.y + r.top, w: w.w * k, h: w.h * k, tilt: s.tilt, mount: MOUNT * k }
  },
})
</script>

<template>
  <div ref="root" class="bench" :class="{ arranging, ready, waiting }" @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="up" @pointerleave="leave" @wheel.prevent="wheel" @contextmenu.prevent>
    <div ref="world" class="world film-scale" :style="{ '--mm': `${mm}px`, 'width': `${layout.w}px`, 'height': `${layout.h}px` }">
      <div class="title" :style="{ left: `${layout.title.x}px`, top: `${layout.title.y}px`, width: `${layout.title.w}px` }">
        <h1 :style="{ fontSize: `${TITLE_PX.size}px` }">{{ heading }}</h1>
        <p v-for="t in lines" :key="t">{{ t }}</p>
      </div>
      <button
        v-for="(m, i) in items" :key="m.id" ref="buttons" type="button" class="slide" :data-i="i" :data-id="m.id"
        :class="{ lifted: lifted === i, gone: hidden === m.id }"
        :style="spots[i] && { transform: `translate(${spots[i].x - half}px, ${spots[i].y - half}px) rotate(${spots[i].tilt}deg)` }"
        :aria-label="`Tấm ${m.no}. ${altOf(m)}. ${caption(m)}${m.favorite ? ', yêu thích' : ''}`"
        @click="clicked($event, m.id)" @keydown="key($event, i)" @focus="focused($event, i)" @blur="blurred"
      >
        <SlideMount v-if="inView.has(i)" :item="m" :tag="tagOf(m)" :big="big" />
      </button>
    </div>
    <component :is="'script'" v-if="served" :innerHTML="early" />
    <div ref="lens" class="lens" :class="mode" aria-hidden="true">
      <div v-if="mode === 'css'" ref="lensWorld" class="lens-world film-scale" :style="{ '--mm': `${mm}px` }">
        <span v-for="i in near" :key="i" class="slide" :style="{ transform: `translate(${spots[i]!.x - half}px, ${spots[i]!.y - half}px) rotate(${spots[i]!.tilt}deg)` }"><SlideMount :item="items[i]!" sharp :tag="tagOf(items[i]!)" :big="big" /></span>
      </div>
      <i class="ring" />
    </div>
  </div>
</template>

<style scoped>
.bench { position: absolute; inset: 0; overflow: clip; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; background: var(--table-light), var(--glass); }
/* Máy tính: hàng nút dưới nằm trên mép bàn, không nổi trên phim */
@media (min-width: 761px) { .bench { bottom: 68px; border-bottom: 1px solid var(--rule); } }
@media (hover: hover) { .bench:not(.arranging), .bench:not(.arranging) .slide { cursor: none; } }
.arranging, .arranging .slide { cursor: grab; }
.arranging:active, .arranging:active .slide { cursor: grabbing; }
.world { position: absolute; left: 0; top: 0; transform-origin: 0 0; transform: var(--at, none); visibility: var(--seen, hidden); }
.ready .world { visibility: visible; transition: opacity 180ms linear; } .waiting .world { opacity: .45; }
.world[data-far] :deep(.aside) { display: none; }
.title { position: absolute; pointer-events: none; }
.title h1 { line-height: 46px; letter-spacing: 0; white-space: nowrap; }
.title p + p { margin-top: 0; } .title h1 + p { margin-top: 8px; }
.title p { font: var(--text-small); line-height: 20px; color: var(--ink-soft); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.slide { position: absolute; left: 0; top: 0; display: block; padding: 0; border: 0; background: none; width: var(--mount-size); height: var(--mount-size); border-radius: var(--radius-mount); box-shadow: var(--lift-0); -webkit-touch-callout: none; }
.slide::before { content: ""; position: absolute; inset: 0; border-radius: inherit; box-shadow: 0 0 34px 6px rgb(20 25 26 / .34); opacity: 0; pointer-events: none; }
.slide:focus-visible { box-shadow: 0 0 0 3px var(--glass), 0 0 0 7px var(--ink); }
.slide.lifted { box-shadow: var(--lift-2); z-index: var(--z-lifted); }
/* Tấm đang được xem đã rời bàn: chỗ của nó để trống */
.slide.gone { visibility: hidden; }
.lens { position: absolute; left: 0; top: 0; border-radius: 50%; pointer-events: none; visibility: hidden; will-change: transform; z-index: var(--z-loupe); box-shadow: var(--lift-2); }
.lens.css { overflow: hidden; background: var(--glass-hot); }
.lens-world { position: absolute; left: 0; top: 0; transform-origin: 0 0; }
.lens :deep(canvas) { display: block; border-radius: 50%; }
.ring { position: absolute; inset: -5px; border-radius: 50%; border: 7px solid var(--loupe-ring); }
.lens.css .ring { inset: 0; }
:global([data-lite] .slide) { --lift-0: 0 0 0 1px rgb(20 25 26 / .12); }
:global([data-lite] .slide .leak) { display: none; } :global([data-lite] .slide .mount) { background-image: none; }
/* Máy yếu: bỏ filter, làm nhạt bằng độ trong để GPU đỡ việc */
:global([data-lite] .slide .mount:not(.sharp) .win) { filter: none; opacity: .72; }
</style>
