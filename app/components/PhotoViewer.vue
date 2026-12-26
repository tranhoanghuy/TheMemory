<script setup lang="ts">
import { animate, motionValue } from 'motion-v'
import type { PhotoTalk, SheetDialog } from '#components'
import type { MarkKind } from '#shared/types/api'

export interface Origin { cx: number, cy: number, w: number, h: number, tilt: number, mount: number }
const props = defineProps<{ items: Slide[], names: string[], me?: 0 | 1, back?: string, origin: (id: string) => Origin | null }>()
const emit = defineEmits<{ lifted: [id: string | null], closed: [id: string], note: [m: Slide], edit: [m: Slide], like: [m: Slide], patch: [m: Slide], share: [m: Slide], remove: [m: Slide] }>()

const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const stage = useTemplateRef<HTMLElement>('stage')
const strip = useTemplateRef<HTMLElement>('strip')
const index = ref(-1)
const loaded = reactive(new Set<string>())
const box = reactive({ cx: 0, cy: 0, w: 0, h: 0, vw: 0 })
const item = computed(() => props.items[index.value])
const around = computed(() => [index.value - 1, index.value, index.value + 1].filter(i => i >= 0 && i < props.items.length))

/* p: 0 là nằm trên bàn, 1 là phóng hết cỡ. Một spring duy nhất nên bấm đóng giữa chừng vẫn quay về mượt. */
const p = motionValue(0), ox = motionValue(0), oy = motionValue(0)
/* Phóng to: z là độ phóng, px py là độ lệch so với giữa khung */
const z = motionValue(1), px = motionValue(0), py = motionValue(0), MAX = 4, zoomed = ref(false)
const frame = ref(0) // cạnh khung slide so với bề rộng ảnh, lấy từ chính tấm trên bàn
let from: Origin | null = null
let reduced = false, closing = false
let lift = parseSpring('')

const broken = ref(false)
/** Cỡ thật của video; w, h trong kho là của dải phim minh họa */
/** Vẽ xong thì nét sáp mờ đi, không nằm mãi trên mặt người; nút Yêu thích giữ trạng thái */
const marked = ref(''); let unmark = 0
function like(m: Slide) { clearTimeout(unmark); marked.value = m.favorite ? '' : m.id; unmark = window.setTimeout(() => { marked.value = '' }, 1150); emit('like', m) }
/** Dấu bút sáp: vẽ ngay dưới tay, hỏng thì trả lại. Bấm lại dấu đang có là lau đi. */
const talk = useTemplateRef<InstanceType<typeof PhotoTalk>>('talk'), oops = ref('')
const mineOf = (m: Slide) => m.marks?.find(v => v.by === props.me)?.mark ?? null
const touched = new Map<string, Slide>() // bản mới nhất của tấm vừa sửa, để lượt gửi về muộn vẫn sửa được khi tấm đã ra khỏi dãy đang lướt
function patch(id: string, change: (m: Slide) => Slide) { const m = props.items.find(v => v.id === id) ?? touched.get(id); if (m) { const next = change(m); touched.set(id, next); emit('patch', next) } }
/** Mỗi tấm gửi một lượt một. sure: dấu kho đã nhận; want: lần chọn cuối, đang gửi thì chờ xong mới gửi tiếp. */
const drawing = new Map<string, { sure: MarkKind | null, want: MarkKind | null }>()
async function draw(m: Slide, kind: MarkKind) {
  const was = mineOf(m), want = was === kind ? null : kind, line = drawing.get(m.id)
  oops.value = ''; patch(m.id, v => withMark(v, props.me!, want))
  if (line) { line.want = want; return }
  const q = { sure: was, want }; drawing.set(m.id, q)
  try {
    while (q.want !== q.sure) { const mark = q.want; await $fetch(`/api/memories/${m.id}/mark`, { method: 'PUT', body: { mark } }); q.sure = mark }
  }
  catch (e) { patch(m.id, v => withMark(v, props.me!, q.sure)); if (item.value?.id === m.id) oops.value = say(e) }
  finally { drawing.delete(m.id) }
}
function openTalk(m: Slide) { touched.set(m.id, m); talk.value?.open() }
const real = ref<{ w: number, h: number } | null>(null), still = ref(''), others = useTemplateRef<InstanceType<typeof SheetDialog>>('others')
watch(index, () => { broken.value = false; oops.value = ''; real.value = null; still.value = ''; void poster() })
/** Mạng chậm thì thấy ngay một khung hình, không phải ô xám */
async function poster() {
  const m = item.value
  if (!m?.video) return
  const s = await stillOf(m.sm)
  if (s && item.value?.id === m.id) { still.value = s.url; real.value ??= { w: s.w, h: s.h } }
}
watch(real, () => paint())
watch(() => item.value?.id, () => { if (item.value && props.me !== undefined) void keepRecent(item.value, props.names) })
const fitted = (m: { w: number, h: number }) => { const k = Math.min(box.w / m.w, box.h / m.h); return { w: m.w * k, h: m.h * k } }

function measure() {
  const r = stage.value!.getBoundingClientRect()
  Object.assign(box, { cx: r.left + r.width / 2, cy: r.top + r.height / 2, w: r.width, h: r.height, vw: innerWidth })
}
function paint() {
  const d = dialog.value, m = item.value
  if (!d || !m) return
  const t = p.get(), x = ox.get(), y = oy.get()
  d.style.setProperty('--p', String(clamp(t, 0, 1)))
  for (const el of d.querySelectorAll<HTMLElement>('.photo')) {
    const i = Number(el.dataset.i)
    if (i !== index.value) {
      el.style.transform = `translate(${box.cx + (i - index.value) * box.vw + x}px,${box.cy}px) translate(-50%,-50%)`
      el.style.opacity = x === 0 && !closing ? '0' : String(clamp(t, 0, 1))
      continue
    }
    const f = from, w = fitted(m).w
    const s = f ? lerp(f.w / w, 1, t) : 1
    const cx = f ? lerp(f.cx, box.cx, t) : box.cx, cy = f ? lerp(f.cy, box.cy, t) : box.cy
    el.style.transform = `translate(${cx + x + px.get()}px,${cy + y + py.get()}px) translate(-50%,-50%) rotate(${f ? f.tilt * (1 - t) : 0}deg) scale(${s * z.get()})`
    // video đã hiện thì dải phim minh họa phía sau nhường chỗ
    el.style.opacity = String((f ? 1 : clamp(t, 0, 1)) * (real.value ? 1 - clamp((t - 0.7) * 3.4, 0, 1) : 1))
  }
}
const stops = [p, ox, oy, z, px, py].map(v => v.on('change', paint))
const spring = (v: typeof p, to: number, done?: () => void, velocity?: number) =>
  animate(v, to, reduced ? { duration: 0.14, ease: 'linear', onComplete: done } : { type: 'spring', ...lift, ...(velocity === undefined ? {} : { velocity }), onComplete: done })

async function open(id: string) {
  reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  lift = parseSpring(getComputedStyle(document.documentElement).getPropertyValue('--spring-lift'))
  closing = false
  index.value = props.items.findIndex(m => m.id === id)
  await nextTick()
  if (!dialog.value!.open) dialog.value!.showModal()
  measure()
  from = reduced ? null : props.origin(id)
  frame.value = from ? from.mount / from.w : 0
  p.jump(0); ox.jump(0); oy.jump(0); flat()
  await nextTick()
  paint()
  emit('lifted', id)
  spring(p, 1)
  center(false)
}
function close(velocity?: number) {
  const m = item.value
  if (!m || closing) return
  closing = true
  flat(true)
  if (!reduced) {
    // Gộp độ lệch do ngón tay kéo vào điểm xuất phát, để tấm phim bay thẳng về chỗ cũ
    from = props.origin(m.id)
    frame.value = from ? from.mount / from.w : 0
    spring(ox, 0); spring(oy, 0)
  }
  spring(p, 0, () => {
    dialog.value?.close()
    emit('lifted', null); emit('closed', m.id)
    index.value = -1; closing = false
  }, velocity)
}
function go(step: number, velocity?: number) {
  const n = index.value + step
  if (closing || n < 0 || n >= props.items.length) { spring(ox, 0, undefined, velocity); return }
  show(n, velocity)
}
async function show(n: number, velocity?: number) {
  if (closing || n === index.value) return
  const step = n > index.value ? 1 : -1
  p.jump(1); flat()
  index.value = n
  from = null // chỗ cũ trên bàn chỉ cần tính lại khi đóng
  emit('lifted', props.items[n]!.id)
  await nextTick()
  if (reduced) { ox.jump(0); paint() }
  else { ox.jump(ox.get() + step * box.vw); spring(ox, 0, undefined, velocity) }
  center(true)
}
/* Dải phim chỉ vẽ những khung gần chỗ đang xem; cuộn nghìn tấm vẫn mở nhanh */
const NEAR = 16, mid = ref(0)
const film = computed(() => { const from = Math.max(0, mid.value - NEAR); return { from, after: Math.max(0, props.items.length - mid.value - NEAR - 1), list: props.items.slice(from, mid.value + NEAR + 1) } })
watch(index, (i) => { if (i >= 0) mid.value = i }, { flush: 'sync' })
function drift() {
  const s = strip.value!, step = (s.firstElementChild as HTMLElement).offsetWidth * 38 / 36, at = clamp(Math.round(s.scrollLeft / step), 0, props.items.length - 1)
  if (Math.abs(at - mid.value) > 5) mid.value = at
}
function center(smooth: boolean) {
  const s = strip.value, el = s?.children[index.value - film.value.from] as HTMLElement | undefined
  if (s && el) s.scrollTo({ left: el.offsetLeft + el.offsetWidth / 2 - s.clientWidth / 2, behavior: smooth && !reduced ? 'smooth' : 'instant' })
}

/* ---------- phóng to ---------- */
function flat(soft = false) {
  zoomed.value = false
  for (const [v, to] of [[z, 1], [px, 0], [py, 0]] as const) { if (soft) spring(v, to); else v.jump(to) }
}
/** Phóng quanh một điểm trên màn hình và giữ ảnh không trôi khỏi khung */
function zoomTo(k: number, x = box.cx, y = box.cy, soft = false) {
  if (item.value?.video || closing) return
  const to = clamp(k, 1, MAX), r = to / z.get(), f = fitted(item.value!), side = Math.max(0, (f.w * to - box.w) / 2), tall = Math.max(0, (f.h * to - box.h) / 2)
  const nx = clamp((px.get() - (x - box.cx)) * r + x - box.cx, -side, side), ny = clamp((py.get() - (y - box.cy)) * r + y - box.cy, -tall, tall)
  zoomed.value = to > 1.02
  for (const [v, end] of [[z, to], [px, nx], [py, ny]] as const) { if (soft) spring(v, end); else v.jump(end) }
}
function wheel(e: WheelEvent) { if (e.ctrlKey || zoomed.value) zoomTo(z.get() * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016)), e.clientX, e.clientY) }

/* Một ngón: vuốt ngang để đổi tấm, kéo xuống để về bàn; đang phóng to thì kéo ảnh. Hai ngón: phóng to. */
const fingers = new Map<number, { x: number, y: number }>()
let pinch: { d: number, x: number, y: number } | null = null, tap = { t: -1e4, x: 0, y: 0 }
function spread() { const [a, b] = [...fingers.values()] as [{ x: number, y: number }, { x: number, y: number }]; return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } }
let start: { id: number, x: number, y: number, t: number, axis: '' | 'x' | 'y' } | null = null
let prev = { x: 0, y: 0, t: 0, vx: 0, vy: 0 }
function down(e: PointerEvent) {
  if (e.button !== 0 || closing || fingers.size > 1) return
  stage.value!.setPointerCapture(e.pointerId)
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  if (fingers.size === 2) { // có ngón thứ hai thì không còn là vuốt
    start = null; tap.t = -1e4; pinch = spread()
    spring(ox, 0); spring(oy, 0)
    return
  }
  start = { id: e.pointerId, x: e.clientX - ox.get(), y: e.clientY, t: e.timeStamp, axis: '' }
  prev = { x: e.clientX, y: e.clientY, t: e.timeStamp, vx: 0, vy: 0 }
}
function move(e: PointerEvent) {
  const was = fingers.get(e.pointerId)
  if (!was) return
  const mx = e.clientX - was.x, my = e.clientY - was.y
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  if (pinch) {
    if (fingers.size < 2) return
    const now = spread()
    if (!item.value?.video) { px.jump(px.get() + now.x - pinch.x); py.jump(py.get() + now.y - pinch.y) }
    zoomTo(z.get() * now.d / pinch.d, now.x, now.y)
    pinch = now
    return
  }
  if (!start || start.id !== e.pointerId) return
  if (zoomed.value) {
    if (!start.axis && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 7) return
    start.axis = 'x'
    px.jump(px.get() + mx); py.jump(py.get() + my)
    return zoomTo(z.get())
  }
  const dx = e.clientX - start.x, dy = e.clientY - start.y, dt = Math.max(1, e.timeStamp - prev.t)
  if (!start.axis) {
    if (Math.hypot(dx, dy) < 7) return
    start.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'
  }
  prev = { x: e.clientX, y: e.clientY, t: e.timeStamp, vx: (e.clientX - prev.x) / dt * 1000, vy: (e.clientY - prev.y) / dt * 1000 }
  if (start.axis === 'x') {
    const edge = (dx > 0 && index.value === 0) || (dx < 0 && index.value === props.items.length - 1)
    ox.set(edge ? dx * 0.3 : dx)
  }
  else { oy.set(dy > 0 ? dy : dy * 0.25) }
}
function up(e: PointerEvent) {
  if (!fingers.delete(e.pointerId)) return
  if (pinch) { // nhấc một ngón: ngón còn lại không được tính là vuốt
    if (!fingers.size) { pinch = null; if (z.get() < 1.15) flat(true) }
    return
  }
  const s = start
  start = null
  if (s && !s.axis && e.type === 'pointerup') {
    const twice = e.timeStamp - tap.t < 320 && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 32
    tap = { t: twice ? -1e4 : e.timeStamp, x: e.clientX, y: e.clientY }
    if (twice) zoomTo(zoomed.value ? 1 : 2.5, e.clientX, e.clientY, true)
  }
  if (!s?.axis || zoomed.value) return
  const stale = e.timeStamp - prev.t > 80, vx = stale ? 0 : prev.vx, vy = stale ? 0 : prev.vy
  if (e.type === 'pointercancel') { spring(ox, 0); spring(oy, 0); return }
  if (s.axis === 'x') {
    const far = ox.get() + vx * 0.15
    if (far < -box.vw * 0.22) go(1, vx)
    else if (far > box.vw * 0.22) go(-1, vx)
    else spring(ox, 0, undefined, vx)
  }
  else if (oy.get() + vy * 0.15 > 130) close()
  else spring(oy, 0, undefined, vy)
}
function key(e: KeyboardEvent) {
  if ((e.target as HTMLElement).tagName === 'VIDEO') return // mũi tên trong video là tua
  if (e.key === '+' || e.key === '=') zoomTo(z.get() * 1.4, undefined, undefined, true)
  else if (e.key === '-') zoomTo(z.get() / 1.4, undefined, undefined, true)
  else if (e.key === '0') zoomTo(1, undefined, undefined, true)
  else if (e.key === 'ArrowRight') go(1)
  else if (e.key === 'ArrowLeft') go(-1)
  else return
  e.preventDefault()
}
function resize() { if (index.value >= 0) { measure(); void nextTick(paint) } }
// Ghi chú dài hay ngắn làm vùng ảnh cao thấp khác nhau: đo lại mỗi khi nó đổi cỡ
let ro: ResizeObserver | undefined
watch(stage, (el) => { ro?.disconnect(); if (el) { ro = new ResizeObserver(resize); ro.observe(el) } })
onMounted(() => addEventListener('resize', resize))
onBeforeUnmount(() => { ro?.disconnect(); removeEventListener('resize', resize); stops.forEach(s => s()) })
// Danh sách có thể dài thêm về cả hai phía trong lúc xem: bám theo tấm, không bám theo số thứ tự
watch(() => props.items, (now, old) => {
  const id = old[index.value]?.id
  if (!id) return
  const at = now.findIndex(m => m.id === id)
  if (at >= 0) { index.value = at; void nextTick(() => { paint(); center(false) }) }
})
defineExpose({ open, close: () => close() })
</script>

<template>
  <dialog ref="dialog" class="viewer" :class="{ zoomed }" :aria-label="item && altOf(item)" @cancel.prevent="close()" @keydown="key">
    <div class="glass" />
    <template v-if="item">
      <div class="bar fade">
        <button type="button" class="btn" @click="close()">{{ back ?? 'Về bàn sáng' }}</button>
        <button v-if="me !== undefined" type="button" class="btn like" :aria-pressed="item.favorite" @click="like(item)"><svg viewBox="0 0 24 18" aria-hidden="true"><path d="M5 4C10 1 19 2 21 7 22 13 15 17 9 16 2 15 1 7 8 3" /></svg>Yêu thích</button>
        <button v-if="me !== undefined" type="button" class="btn" @click="others?.open()">Việc khác</button>
      </div>
      <div class="step fade">
        <button type="button" class="btn" :disabled="index === 0" @click="go(-1)">Tấm trước</button>
        <span class="count" aria-live="polite">Tấm {{ index + 1 }} trên {{ items.length }}</span>
        <button type="button" class="btn" :disabled="index === items.length - 1" @click="go(1)">Tấm sau</button>
      </div>
      <div ref="stage" class="stage" @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="up" @wheel.prevent="wheel" />
      <figure v-for="i in around" :key="items[i]!.id" class="photo" :data-i="i" :style="{ width: `${fitted(items[i]!).w}px`, height: `${fitted(items[i]!).h}px`, backgroundImage: `url(${items[i]!.blur})` }">
        <span v-if="i === index && frame" class="mount" :style="{ width: `${fitted(item).w * frame}px`, aspectRatio: 1 }" />
        <img :src="items[i]!.sm" alt="" crossorigin="anonymous" draggable="false">
        <img :src="items[i]!.hi" :alt="i === index ? altOf(items[i]!) : ''" crossorigin="anonymous" draggable="false" decoding="async" class="hi" :class="{ in: loaded.has(items[i]!.id) }" @load="loaded.add(items[i]!.id)">
        <img v-if="i === index" :src="items[i]!.sm" alt="" crossorigin="anonymous" class="pale" draggable="false">
        <WaxMark :on="items[i]!.favorite && marked === items[i]!.id" class="wax" />
      </figure>
      <div v-if="item.video" class="film-play fade">
        <video v-if="!broken" :key="item.id" :src="item.video.url" :poster="still || undefined" controls playsinline preload="metadata"
          :style="real && { width: `${fitted(real).w}px`, height: `${fitted(real).h}px` }" :aria-label="altOf(item)" @error="broken = true" @loadedmetadata="real = { w: ($event.target as HTMLVideoElement).videoWidth || 16, h: ($event.target as HTMLVideoElement).videoHeight || 9 }"
        />
        <p v-else>Máy này không phát được video này. <a :href="`/api/memories/${item.id}/original`" download>Tải video gốc</a></p>
      </div>
      <div class="words">
      <section v-for="who in ([0, 1] as const)" :key="who" class="note fade" :class="who ? 'right' : 'left'">
        <template v-if="item.notes.some(n => n.by === who)">
          <h3>{{ names[who] }}</h3>
          <p :tabindex="item.notes.find(n => n.by === who)!.text.length > 300 ? 0 : undefined">{{ item.notes.find(n => n.by === who)!.text }}</p>
          <button v-if="who === me" type="button" class="btn write" @click="emit('note', item)">Sửa ghi chú</button>
        </template>
      </section>
      <div class="info fade">
        <h2>{{ longDate(item.date) }}</h2>
        <p v-if="item.place || me !== undefined" class="where">{{ item.place ?? 'Chưa rõ nơi chụp' }}<template v-if="!item.notes.length">. Chưa ai viết gì cho tấm này.</template></p>
        <p v-if="oops" role="alert">{{ oops }}</p>
        <p v-else-if="item.marks?.length" class="drawn">{{ item.marks.map(k => `${names[k.by]}: ${markName(k.mark)}`).join('. ') }}</p>
        <div v-if="me !== undefined" class="hands"><div class="react">
          <button v-for="k in MARKS" :key="k.kind" type="button" class="btn mark" :aria-pressed="mineOf(item) === k.kind" :aria-label="k.name" :title="k.name" @click="draw(item, k.kind)"><MarkGlyph :kind="k.kind" /></button>
          <button type="button" class="btn" @click="openTalk(item)">Bình luận{{ item.talk ? `, ${item.talk}` : '' }}</button>
        </div>
        <div class="fix"><button v-if="!item.notes.some(n => n.by === me)" type="button" class="btn" @click="emit('note', item)">Viết ghi chú</button><button type="button" class="btn" @click="emit('edit', item)">Sửa ngày, nơi chụp</button></div></div>
        <p v-if="item.film">Đây là vài khung hình từ một video. Người gửi chỉ chia sẻ hình, không kèm video.</p>
        <p v-if="item.credit" class="credit">Ảnh mẫu: <a :href="item.credit.url" target="_blank" rel="noreferrer">{{ item.credit.author }}, Unsplash</a></p>
      </div>
      </div>
      <div class="film film-scale fade">
        <div ref="strip" class="frames" :style="{ '--before': film.from, '--after': film.after }" @scroll.passive="drift">
          <button v-for="(m, i) in film.list" :key="m.id" type="button" :aria-label="`Tấm ${film.from + i + 1}: ${altOf(m)}`" :aria-current="film.from + i === index" @click="show(film.from + i)">
            <img :src="m.sm" alt="" crossorigin="anonymous" loading="lazy" draggable="false">
          </button>
        </div>
      </div>
    </template>
  </dialog>
  <PhotoTalk v-if="me !== undefined" ref="talk" :item="item" :names="names" :me="me" @count="(id, n) => patch(id, v => v.talk === n ? v : { ...v, talk: n })" />
  <SheetDialog v-if="me !== undefined" ref="others" title="Việc khác">
    <div v-if="item" class="others" @click.capture="others?.close()">
      <button type="button" class="btn" @click="emit('share', item)">Chia sẻ tấm này</button>
      <a class="btn" :href="`/api/memories/${item.id}/original`" download>Tải {{ item.video ? 'video' : 'ảnh' }} gốc</a>
      <button type="button" class="btn" @click="emit('remove', item)">Xóa tấm này</button>
    </div>
  </SheetDialog>
</template>

<style scoped>
.viewer { position: fixed; inset: 0; width: 100%; height: 100%; max-width: none; max-height: none; border: 0; padding: 0; margin: 0; background: none; color: var(--ink); overflow: clip; overscroll-behavior: contain; --film-h: calc(35 * 3px); }
.viewer::backdrop { background: none; }
.viewer[open] { display: grid; grid-template: 76px minmax(0, 1fr) 128px var(--film-h) / 248px minmax(0, 1fr) 248px; column-gap: 28px; padding: 0 48px 20px; }
.glass { position: fixed; inset: 0; background: var(--table-light), var(--glass); opacity: var(--p, 0); }
.fade { opacity: clamp(0, (var(--p, 0) - .7) * 3.4, 1); position: relative; z-index: 2; }
.bar { grid-area: 1 / 1 / 2 / 3; justify-self: start; display: flex; align-items: center; gap: 20px; }
.count { font: var(--text-small); color: var(--ink-soft); font-variant-numeric: tabular-nums; }
.step { grid-area: 1 / 2 / 2 / 4; justify-self: end; align-self: center; display: flex; align-items: center; gap: 14px; }
.wax { position: absolute; inset: 1.5%; width: 97%; height: 97%; stroke-width: 5; opacity: clamp(0, (var(--p, 0) - .7) * 3.4, 1); } .wax :deep(path) { vector-effect: non-scaling-stroke; }
.others { display: grid; gap: 8px; }
.like { gap: 8px; } .like svg { width: 22px; fill: none; stroke: currentColor; stroke-width: 1.5; } .like[aria-pressed="true"] { background: var(--glass); color: var(--ink); border-color: var(--wax); } .like[aria-pressed="true"] svg { stroke: var(--wax); stroke-width: 3; }
.stage { grid-area: 2 / 2; touch-action: none; z-index: 1; cursor: grab; }
.stage:active { cursor: grabbing; }
.photo { position: fixed; left: 0; top: 0; margin: 0; background-size: cover; will-change: transform; box-shadow: var(--lift-2); }
.photo img { position: absolute; inset: 0; width: 100%; height: 100%; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
.hi { opacity: 0; transition: opacity var(--fade) linear; } .hi.in { opacity: 1; }
/* Lúc còn trên bàn ảnh nhạt như phim chưa soi, càng nhấc lên càng đủ màu */
.pale { filter: var(--film-rest); opacity: calc(1 - var(--p, 0)); }
.mount { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); background: var(--mount); border-radius: 3%; opacity: clamp(0, 1 - var(--p, 0) * 2.2, 1); box-shadow: var(--lift-1); }
/* Đoạn phim được nhấc lên rồi chiếu ngay tại chỗ */
.film-play { grid-area: 2 / 2; min-height: 0; min-width: 0; display: grid; grid-template: minmax(0, 1fr) / minmax(0, 1fr); place-items: center; pointer-events: none; }
.film-play video { max-width: 100%; max-height: 100%; width: 100%; height: 100%; object-fit: contain; background: var(--film); pointer-events: auto; }
.film-play p { background: var(--film); color: #F4EDE6; padding: 20px 24px; pointer-events: auto; } .film-play a { text-decoration: underline; text-underline-offset: 3px; display: inline-flex; min-height: 44px; align-items: center; }
.words { display: contents; }
/* Ghi chú dài thì cuộn ngay trong cột của nó, nút sửa luôn còn trên màn */
.note { align-self: center; max-height: 100%; min-height: 0; display: flex; flex-direction: column; align-items: flex-start; } .note > p { min-height: 0; overflow-y: auto; overscroll-behavior: contain; } .note > .btn { flex: none; }
.write { margin-top: 12px; }
.note.left { grid-area: 2 / 1; } .note.right { grid-area: 2 / 3; }
.note h3 { font: var(--text-label); margin-bottom: 10px; }
.note p { font: var(--text-note); overflow-wrap: anywhere; }
.info { grid-area: 3 / 2; padding-top: 18px; }
  .info { display: grid; grid-template-columns: minmax(0, max-content) auto; justify-content: center; gap: 0 32px; align-content: start; }
.info > * { grid-column: 1; } .info { grid-template-rows: repeat(3, auto) 1fr; } .hands { grid-area: 1 / 2 / 5 / 3 !important; display: grid; gap: 8px; align-content: start; } .react { display: flex; gap: 8px; } .mark { padding: 0 9px; } .mark[aria-pressed="true"] { background: var(--glass); color: var(--wax); border-color: var(--wax); box-shadow: inset 0 0 0 1px var(--wax); } .mark[aria-pressed="true"]:focus-visible { box-shadow: var(--focus); }
.fix { display: flex; gap: 8px; } @media (min-width: 1024px) and (max-width: 1279px) { .info { grid-column: 1 / 4; } }
.info p { color: var(--ink-soft); }
.credit { font: var(--text-small); } .credit a { text-decoration: underline; text-underline-offset: 3px; }
.film { grid-area: 4 / 1 / 5 / 4; margin: 0 -48px; --mm: 3px; background: var(--film); height: var(--film-h); }
.film::before, .film::after { content: ""; position: absolute; left: 0; right: 0; height: var(--perf-h); background: repeating-linear-gradient(90deg, transparent 0 calc(1.4 * var(--mm)), var(--perf-light) 0 calc(1.4 * var(--mm) + var(--perf-w)), transparent 0 var(--perf-pitch)); }
.film::before { top: calc(2 * var(--mm)); } .film::after { bottom: calc(2 * var(--mm)); }
.frames { position: relative; display: flex; gap: calc(2 * var(--mm)); height: 100%; align-items: center; overflow-x: auto; scrollbar-width: none; padding: 0 calc(50% - 18 * var(--mm)); }
.frames button { flex: none; width: var(--frame-long); height: var(--frame-short); padding: 0; border: 0; background: none; cursor: pointer; opacity: .55; }
.frames button:first-child { margin-left: calc(var(--before) * 38 * var(--mm)); } .frames button:last-child { margin-right: calc(var(--after) * 38 * var(--mm)); }
.frames img { width: 100%; height: 100%; object-fit: cover; border-radius: var(--radius-frame); }
.frames button:hover { opacity: .85; }
.frames [aria-current="true"] { opacity: 1; outline: 3px solid var(--wax); outline-offset: -1px; border-radius: 6px 3px 7px 4px; }
.frames button:focus-visible { opacity: 1; box-shadow: 0 0 0 2px var(--film), 0 0 0 5px #fff; }

/* Đang phóng to: ảnh chiếm cả màn, chỉ còn thanh trên */
.zoomed .words > *, .zoomed .film, .zoomed .step { visibility: hidden; } .zoomed .stage::after { content: ""; position: fixed; inset: 76px 0 0; }

@media (max-width: 1023px) {
  .viewer[open] { grid-template: calc(64px + env(safe-area-inset-top)) minmax(0, 52fr) auto auto / minmax(0, 1fr); padding: 0 0 calc(16px + env(safe-area-inset-bottom)); align-content: start; }
  .viewer[open] { grid-template-rows: calc(64px + env(safe-area-inset-top)) minmax(180px, 1fr) auto minmax(0, auto); }
  .bar { grid-area: 1 / 1; padding: env(safe-area-inset-top) 12px 0; gap: 8px; }
  .bar { justify-self: stretch; justify-content: space-between; } .step { grid-area: 3 / 1; justify-self: stretch; justify-content: space-between; padding: 10px 12px 0; } .bar .btn { padding: 0 10px; } .like svg { display: none; } .like[aria-pressed="true"] { box-shadow: inset 0 0 0 2px var(--wax); }
  .stage, .film-play { grid-area: 2 / 1; }
  .words { grid-area: 4 / 1; display: flex; flex-direction: column; min-height: 0; max-height: 46dvh; overflow-y: auto; overscroll-behavior: contain; position: relative; z-index: 2; }
  .info { grid-template-columns: minmax(0, 1fr); grid-template-rows: none; } .hands { grid-area: auto / 1 / auto / 2 !important; margin-top: 10px; } .react .btn:last-child { flex: 1; padding: 0 8px; } .fix { flex-wrap: wrap; }
  .words > * { flex: none; } .info { order: -1; padding: 14px 16px 0; }
  .note { padding: 14px 16px 0; align-self: stretch; max-height: none; } .note > p { overflow: visible; } .note:empty { display: none; }
  .note h3 { margin-bottom: 2px; } .note p { font-size: 1.1875rem; line-height: 1.4; }
  .note.left { margin-right: 56px; } .note.right { margin-left: 56px; }
  .film { display: none; }
}
</style>
