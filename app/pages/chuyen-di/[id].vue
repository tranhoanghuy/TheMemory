<script setup lang="ts">
import type { MemoryEdit, PhotoViewer, ReelSection, ShareSheet, SheetDialog, UndoNotice, UploadGate } from '#components'
import type { Memory, Trip } from '#shared/types/api'

/** Một chuyến mở ra: bìa, tên, rồi toàn bộ ảnh theo từng ngày */
const route = useRoute(), router = useRouter(), api = useApi(), me = useMe(), id = String(route.params.id)
const { arrivals } = useUploads()
const { data, error, refresh } = await useAsyncData<Trip>(`trip-${id}`, () => api<Trip>(`/api/reels/${id}/trip`))
const reel = computed(() => data.value?.reel), days = computed(() => data.value?.days ?? [])
useHead({ title: () => reel.value ? reelTitle(reel.value) : 'Chuyến đi' })
const names = computed(() => [0, 1].map(s => me.value?.people?.find(p => p.slot === s)?.name ?? 'Người ấy'))
const viewer = useTemplateRef<InstanceType<typeof PhotoViewer>>('viewer'), edit = useTemplateRef<InstanceType<typeof MemoryEdit>>('edit'), notice = useTemplateRef<InstanceType<typeof UndoNotice>>('notice')
const gate = useTemplateRef<InstanceType<typeof UploadGate>>('gate'), shareSheet = useTemplateRef<InstanceType<typeof ShareSheet>>('shareSheet'), nameSheet = useTemplateRef<InstanceType<typeof SheetDialog>>('nameSheet')
const sections = new Map<string, InstanceType<typeof ReelSection>>(), keyOf = (d: string | null) => d ?? 'chua-ro'
function keep(d: string, el: unknown) { if (el) sections.set(d, el as InstanceType<typeof ReelSection>); else sections.delete(d) }
const version = ref(0)
async function renew() { await refresh(); version.value++ }

const page = useTemplateRef<HTMLElement>('page'), cols = ref(6), rowH = ref(150)
let ro: ResizeObserver | undefined, timer = 0
onMounted(() => {
  ro = new ResizeObserver(([e]) => {
    const w = e!.contentRect.width
    if (!w) return
    cols.value = w < 760 ? 3 : Math.max(4, Math.floor(w / 190)); rowH.value = Math.round((w / cols.value - 4) * 2 / 3 + 33)
  })
  if (page.value) ro.observe(page.value)
  if (route.query.tam) void jump(String(route.query.tam))
})
onBeforeUnmount(() => { ro?.disconnect(); clearTimeout(timer) })
watch(arrivals, () => { clearTimeout(timer); timer = window.setTimeout(() => { if (lifted.value) stale = true; else void renew() }, 900) })

/* Xem một tấm: mở ngay với những tấm của ngày đó, rồi nối thêm các ngày khác để lướt hết cả chuyến */
const items = shallowRef<Slide[]>([]), lifted = ref<string | null>(null)
let stale = false
async function gather() {
  for (const d of days.value) await sections.get(keyOf(d.day))?.everything()
  // đọc sau khi nạp xong hết, để giữ thay đổi vừa bấm trong lúc nạp
  const all: Slide[] = []
  for (const d of days.value) all.push(...await sections.get(keyOf(d.day))?.everything() ?? [])
  return all.map((m, i) => ({ ...m, no: i + 1 }))
}
async function open(m: string, list: Slide[]) {
  items.value = list; await nextTick(); void viewer.value?.open(m)
  const all = await gather()
  if (lifted.value && all.some(v => v.id === lifted.value)) items.value = all
}
/** Từ thẻ "Mới từ": mở thẳng tấm được nhắc tới */
async function jump(m: string) {
  try {
    const it = await $fetch<Memory>(`/api/memories/${encodeURIComponent(m)}`), list = await sections.get(it.date?.slice(0, 10) ?? 'chua-ro')?.everything()
    if (list?.some(v => v.id === m)) await open(m, list)
    else notice.value?.show('Tấm này không còn trong chuyến.')
  }
  catch (e) { notice.value?.show(say(e)) }
}
function origin(m: string) {
  const el = document.querySelector<HTMLElement>(`.tile[data-id="${CSS.escape(m)}"] .shot`), it = items.value.find(v => v.id === m)
  if (!el || !it) return null
  el.scrollIntoView({ block: 'nearest', behavior: 'instant' })
  const r = el.getBoundingClientRect(), k = Math.min(r.width / it.w, r.height / it.h)
  return { cx: r.left + r.width / 2, cy: r.top + r.height / 2, w: it.w * k, h: it.h * k, tilt: 0, mount: 0 }
}
function saved(m: Memory) {
  if (items.value.find(v => v.id === m.id)?.date !== m.date) stale = true // đổi ngày thì đổi chỗ, có khi sang chuyến khác
  items.value = items.value.map(v => v.id === m.id ? { ...m, no: v.no } : v)
  for (const s of sections.values()) s.patch(m)
}
async function closed(m: string) {
  if (route.query.tam) void router.replace({ query: {} })
  if (stale) { stale = false; await renew() }
  await nextTick(); document.querySelector<HTMLElement>(`.tile[data-id="${CSS.escape(m)}"]`)?.focus({ preventScroll: true })
}
async function like(m: Slide) {
  const favorite = !m.favorite
  saved({ ...m, favorite }) // khoanh ngay dưới tay, hỏng thì trả lại
  try { await $fetch(`/api/memories/${m.id}`, { method: 'PATCH', body: { favorite } }) }
  catch (e) { saved(m); notice.value?.show(say(e)) }
}
async function remove(m: Slide) {
  const set = (deleted: boolean) => $fetch(`/api/memories/${m.id}`, { method: 'PATCH', body: { deleted } })
  try { await set(true) }
  catch (e) { return notice.value?.show(say(e)) }
  viewer.value?.close()
  await renew()
  notice.value?.show('Đã xóa tấm này', () => void set(false).then(renew, e => notice.value?.show(say(e))))
}

/* Tên, bìa, chia sẻ */
const none = new Set<string>(), choosing = ref(false), busy = ref(false), name = ref('')
async function change(body: { title?: string, cover?: string }, done: string) {
  if (busy.value) return
  busy.value = true
  try { await $fetch(`/api/reels/${id}`, { method: 'PATCH', body }); await refresh(); nameSheet.value?.close(); choosing.value = false; notice.value?.show(done) }
  catch (e) { notice.value?.show(say(e)) }
  finally { busy.value = false }
}
async function pick(m: string) { if (choosing.value) { await change({ cover: m }, 'Đã đổi ảnh bìa'); scrollTo({ top: 0 }) } }
async function share() {
  if (reel.value!.total > 500) return notice.value?.show('Mỗi link chia sẻ được tối đa 500 tấm. Vào Kho phim để chọn bớt.')
  busy.value = true
  try {
    const ids = [...new Set((await gather()).map(m => m.id))]
    if (ids.length === reel.value!.total) return shareSheet.value?.open(ids)
    // Có ngày chưa tải được, hoặc chuyến vừa đổi số ảnh. Lấy lại số mới để lần bấm sau đúng; hỏng nữa thì giữ nguyên trang.
    notice.value?.show('Chưa lấy đủ ảnh của chuyến nên chưa chia sẻ được. Đợi một lát rồi bấm Chia sẻ lại.')
    const now = await $fetch<Trip>(`/api/reels/${id}/trip`).catch(() => null)
    if (now) { data.value = now; version.value++ }
  }
  finally { busy.value = false }
}
</script>

<template>
  <main class="page">
    <NuxtLink to="/chuyen-di" class="link">Mọi chuyến đi</NuxtLink>
    <div v-if="error || !reel" class="none"><h1>{{ codeOf(error) === 'not_found' ? 'Chuyến này không còn nữa' : 'Chưa mở được chuyến này' }}</h1><button type="button" class="btn" @click="refresh()">Tải lại</button></div>
    <template v-else>
      <header class="top">
        <div class="cover"><img :src="reel.cover" alt="" crossorigin="anonymous"></div>
        <div>
          <h1>{{ reelTitle(reel) }}</h1>
          <p class="soft">{{ [reelWhen(reel), countOf(reel)].filter(Boolean).join(', ') }}</p>
          <div class="acts">
            <button type="button" class="btn" @click="name = reel.title ?? (reel.place ? `Đi ${reel.place}`.slice(0, 40) : ''); nameSheet?.open()">{{ reel.title ? 'Đổi tên' : 'Đặt tên' }}</button>
            <button type="button" class="btn" :aria-pressed="choosing" @click="choosing = !choosing">Đổi ảnh bìa</button>
            <button type="button" class="btn" :disabled="busy" @click="share">Chia sẻ</button>
            <NuxtLink :to="{ path: '/', query: { cuon: reel.id } }" class="btn">Bày lên bàn</NuxtLink>
          </div>
        </div>
      </header>
      <div ref="page" :style="{ '--tile-h': `${rowH}px` }">
        <section v-for="(d, i) in days" :key="keyOf(d.day)">
          <h2 v-if="!d.day">Chưa rõ ngày</h2><h2 v-else-if="days.length === 1">{{ longDate(d.day) }}</h2>
          <h2 v-else>Ngày {{ i + 1 }} <span class="soft">{{ longDate(d.day) }}, {{ d.total }} tấm</span></h2>
          <ReelSection :ref="el => keep(keyOf(d.day), el)" :source="{ reel: reel.id, ngay: keyOf(d.day) }" :total="d.total" :cols="cols" :row-h="rowH" :picking="choosing" :picked="none" :hidden="lifted" :version="version" @open="open" @pick="pick" />
        </section>
      </div>
    </template>
    <div v-if="choosing" class="bar" role="status"><strong>Bấm vào tấm muốn làm bìa</strong><button type="button" class="btn" @click="choosing = false">Thôi</button></div>
    <SheetDialog ref="nameSheet" title="Tên chuyến đi">
      <form @submit.prevent="change({ title: name }, 'Đã lưu tên')"><label for="trip-name">Tên</label><input id="trip-name" v-model="name" class="field" maxlength="40" required placeholder="Đi Huế" autocomplete="off"><button class="btn main save" :disabled="busy">Lưu tên</button></form>
    </SheetDialog>
    <PhotoViewer ref="viewer" :items="items" :names="names" :me="me?.slot" back="Về chuyến đi" :origin="origin" @note="edit?.open($event, 'note')" @edit="edit?.open($event, 'info')" @like="like" @patch="saved" @share="shareSheet?.open([$event.id])" @remove="remove" @lifted="lifted = $event" @closed="closed" />
    <MemoryEdit ref="edit" @saved="saved" @remove="remove" />
    <UploadGate ref="gate" /><UploadTray @see="$event === id ? renew() : router.push(`/chuyen-di/${$event}`)" /><UndoNotice ref="notice" /><ShareSheet ref="shareSheet" />
    <MainNav calm @add="gate?.pick()" />
  </main>
</template>

<style scoped>
.top { display: grid; grid-template-columns: minmax(0, 3fr) minmax(0, 2fr); gap: 32px; align-items: end; margin: 8px 0 52px; }
.cover { aspect-ratio: 3 / 2; max-height: 62vh; width: 100%; background: var(--film); box-shadow: var(--lift-0); overflow: hidden; } .cover img { width: 100%; height: 100%; object-fit: cover; }
h1 { font: var(--text-display); font-stretch: var(--wdth-title); overflow-wrap: anywhere; } h2 { font: var(--text-heading); margin-bottom: 12px; } h2 .soft { margin-left: 8px; }
.soft { color: var(--ink-soft); font: var(--text-small); }
.acts { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 20px; }
section { margin-bottom: 44px; }
.none { padding: 12vh 0; display: flex; flex-direction: column; align-items: flex-start; gap: 14px; } .none h1 { font: var(--text-title); }
.bar { position: fixed; left: 0; right: 0; bottom: 0; z-index: var(--z-sheet); display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 10px var(--gutter) calc(10px + env(safe-area-inset-bottom)); background: var(--glass); border-top: 1px solid var(--rule-control); } .bar strong { font: var(--text-label); }
.save { margin-top: 16px; }
@media (max-width: 760px) { .top { grid-template-columns: minmax(0, 1fr); gap: 16px; margin-bottom: 36px; } .cover { width: auto; margin-inline: calc(-1 * var(--gutter)); } .acts { display: grid; grid-template-columns: 1fr 1fr; margin-top: 16px; } }
</style>
