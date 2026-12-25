<script setup lang="ts">
import type { MemoryEdit, PhotoViewer, ReelSection, SheetDialog, UndoNotice, UploadGate } from '#components'
import type { Memory, ReelInfo } from '#shared/types/api'

useHead({ title: 'Kho phim' })
const route = useRoute(), router = useRouter(), api = useApi(), me = useMe()
const { arrivals } = useUploads()
const viewer = useTemplateRef<InstanceType<typeof PhotoViewer>>('viewer'), edit = useTemplateRef<InstanceType<typeof MemoryEdit>>('edit')
const notice = useTemplateRef<InstanceType<typeof UndoNotice>>('notice'), gate = useTemplateRef<InstanceType<typeof UploadGate>>('gate')
const moveSheet = useTemplateRef<InstanceType<typeof SheetDialog>>('moveSheet'), placeSheet = useTemplateRef<InstanceType<typeof SheetDialog>>('placeSheet')
const sections = useTemplateRef<InstanceType<typeof ReelSection>[]>('sections')
const names = computed(() => [0, 1].map(s => me.value?.people?.find(p => p.slot === s)?.name ?? 'Người ấy'))

const { data: reels, error, refresh } = await useAsyncData<ReelInfo[]>('reels', () => api<ReelInfo[]>('/api/reels'))
const version = ref(0)
async function renew() { await refresh(); if (term.value) await search(); version.value++ }

/* Bề ngang quyết định số cột */
const page = useTemplateRef<HTMLElement>('page')
const cols = ref(8), rowH = ref(130)
let ro: ResizeObserver | undefined, timer = 0
onMounted(() => {
  ro = new ResizeObserver(([e]) => {
    const w = e!.contentRect.width
    cols.value = w < 760 ? 3 : Math.max(5, Math.floor(w / 158)); rowH.value = Math.round((w / cols.value - 4) * 2 / 3 + 33)
  })
  ro.observe(page.value!)
})
onBeforeUnmount(() => { ro?.disconnect(); clearTimeout(timer) })
watch(arrivals, () => { clearTimeout(timer); timer = window.setTimeout(renew, 900) })

/* Tìm */
const typed = ref(String(route.query.tim ?? '')), term = ref(''), found = ref(0), searching = ref(false)
async function search() {
  const t = typed.value.trim()
  if (!t) { term.value = ''; return }
  searching.value = true
  try { found.value = (await $fetch<{ total: number }>('/api/memories', { query: { q: t, size: 1 } })).total; term.value = t; version.value++ }
  catch (e) { notice.value?.show(say(e)) }
  finally { searching.value = false }
}
let wait = 0
watch(typed, () => { clearTimeout(wait); wait = window.setTimeout(() => { void router.replace({ query: typed.value.trim() ? { tim: typed.value.trim() } : {} }); void search() }, 300) })
onMounted(() => { if (typed.value) void search() })
const jump = (e: Event) => { const s = e.target as HTMLSelectElement; document.getElementById(`r-${s.value}`)?.scrollIntoView({ block: 'start' }); s.value = '' }
const years = computed(() => Map.groupBy(reels.value ?? [], r => r.last?.slice(0, 4) ?? 'Chưa rõ ngày'))

/* Chọn nhiều */
const picking = ref(false), picked = ref(new Set<string>()), busy = ref(false)
let anchor = ''
function pick(id: string, range: boolean, items: Slide[]) {
  picking.value = true
  const next = new Set(picked.value), a = items.findIndex(m => m.id === anchor), b = items.findIndex(m => m.id === id)
  if (range && a >= 0) for (const m of items.slice(Math.min(a, b), Math.max(a, b) + 1)) next.add(m.id)
  else if (next.has(id)) next.delete(id)
  else next.add(id)
  anchor = id; picked.value = next
}
async function pickAll(i: number) { const all = await sections.value![i]!.everything(); picking.value = true; picked.value = new Set([...picked.value, ...all.map(m => m.id)]) }
function stop() { picking.value = false; picked.value = new Set(); anchor = '' }
/** Máy chủ nhận tối đa 500 tấm mỗi lần */
async function bulk(body: Record<string, unknown>, ids = [...picked.value]) {
  busy.value = true
  let last: { reelId?: string } = {}
  try {
    for (let i = 0; i < ids.length; i += 500) { last = await $fetch('/api/memories/bulk', { method: 'POST', body: { ...body, ...(last.reelId ? { reel: last.reelId } : {}), ids: ids.slice(i, i + 500) } }) }
    stop(); await renew(); return true
  }
  catch (e) { notice.value?.show(say(e)); return false }
  finally { busy.value = false }
}
async function removeMany() {
  const ids = [...picked.value]
  if (await bulk({ do: 'delete' })) notice.value?.show(`Đã xóa ${ids.length} tấm`, () => void bulk({ do: 'restore' }, ids))
}
const title = ref(''), place = ref('')
async function move(reel?: string) { if (await bulk({ do: 'move', ...(reel ? { reel } : { title: title.value }) })) { moveSheet.value?.close(); title.value = ''; notice.value?.show('Đã chuyển cuộn') } }
async function setPlace() { if (await bulk({ do: 'place', place: place.value })) { placeSheet.value?.close(); place.value = ''; notice.value?.show('Đã sửa nơi chụp') } }
async function download() {
  const ids = [...picked.value]
  if (ids.length > 30) return notice.value?.show('Mỗi lần tải được tối đa 30 tấm. Bỏ bớt rồi thử lại.')
  for (const id of ids) {
    const a = document.createElement('a'); a.href = `/api/memories/${id}/original`; a.download = ''; a.click()
    await new Promise(r => setTimeout(r, 700))
  }
}

/* Xem một tấm */
const items = shallowRef<Slide[]>([]), lifted = ref<string | null>(null)
async function open(id: string, list: Slide[]) { items.value = list; await nextTick(); viewer.value?.open(id) }
const more = (list: Slide[]) => { if (lifted.value) items.value = list }
function origin(id: string) {
  const el = document.querySelector<HTMLElement>(`.tile[data-id="${id}"] .shot`)
  if (!el) return null
  el.scrollIntoView({ block: 'nearest', behavior: 'instant' })
  const r = el.getBoundingClientRect(), m = items.value.find(v => v.id === id)!, k = Math.min(r.width / m.w, r.height / m.h)
  return { cx: r.left + r.width / 2, cy: r.top + r.height / 2, w: m.w * k, h: m.h * k, tilt: 0, mount: 0 }
}
let stale = false
function saved(m: Memory) { items.value = items.value.map(v => v.id === m.id ? { ...m, no: v.no } : v); stale = true }
async function closed(id: string) {
  if (stale) { stale = false; await renew() }
  await nextTick(); document.querySelector<HTMLElement>(`.tile[data-id="${id}"]`)?.focus({ preventScroll: true })
}
async function remove(m: Slide) { viewer.value?.close(); if (await bulk({ do: 'delete' }, [m.id])) notice.value?.show('Đã xóa tấm này', () => void bulk({ do: 'restore' }, [m.id])) }
const list = computed(() => term.value ? [] : reels.value ?? [])
</script>

<template>
  <main class="kho" :style="{ '--tile-h': `${rowH}px` }">
    <header class="top">
      <NuxtLink to="/" class="btn">Bàn sáng</NuxtLink>
      <input v-model="typed" type="search" class="field find" placeholder="Tìm nơi chụp, ghi chú, tháng 3 2024" aria-label="Tìm trong kho phim" enterkeyhint="search">
      <select v-if="reels && reels.length > 1 && !term" class="field jump" aria-label="Tới cuộn" @change="jump">
        <option value="">Tới cuộn</option>
        <optgroup v-for="[y, rs] in years" :key="y" :label="y"><option v-for="r in rs" :key="r.id" :value="r.id">{{ reelTitle(r) }}, {{ r.total }} tấm</option></optgroup>
      </select>
      <button type="button" class="btn" :aria-pressed="picking" @click="picking ? stop() : picking = true">Chọn nhiều</button>
      <button type="button" class="btn main" @click="gate?.pick()">Thêm ảnh</button>
    </header>

    <div ref="page" class="rolls">
      <h1 class="sr-only">Kho phim</h1>
      <div v-if="error" class="none"><p>{{ say(error) }}</p><button type="button" class="btn" @click="refresh()">Tải lại</button></div>
      <template v-else-if="term">
        <h2 role="status">{{ found ? `${found} tấm khớp “${term}”` : `Không có tấm nào khớp “${term}”` }}</h2>
        <p v-if="!found" class="soft">Thử tên nơi chụp, một chữ trong ghi chú, hoặc tháng và năm. Không cần gõ dấu.</p>
        <ReelSection v-else :source="{ q: term }" :total="found" :cols="cols" :row-h="rowH" :picking="picking" :picked="picked" :hidden="lifted" :version="version" @open="open" @more="more" @pick="pick" />
      </template>
      <div v-else-if="!reels?.length" class="none"><h2>Kho chưa có cuộn nào</h2><p>Thêm vài tấm, ảnh cùng một dịp sẽ tự vào chung một cuộn.</p><button type="button" class="btn main" @click="gate?.pick()">Thêm ảnh</button></div>
      <section v-for="(r, i) in list" :id="`r-${r.id}`" :key="r.id" :aria-labelledby="`h-${r.id}`">
        <div class="head">
          <div><h2 :id="`h-${r.id}`">{{ reelTitle(r) }}</h2><p class="soft">{{ r.kind === 'undated' ? '' : `${dateRange(r.first, r.last)}, ` }}{{ r.total }} tấm</p></div>
          <button v-if="picking" type="button" class="btn" @click="pickAll(i)">Chọn cả cuộn</button>
          <NuxtLink v-else :to="{ path: '/', query: { cuon: r.id } }" class="btn">Bày lên bàn</NuxtLink>
        </div>
        <ReelSection ref="sections" :source="{ reel: r.id }" :total="r.total" :cols="cols" :row-h="rowH" :picking="picking" :picked="picked" :hidden="lifted" :version="version" @open="open" @more="more" @pick="pick" />
      </section>
      <NuxtLink v-if="!term" to="/thung-rac" class="btn">Thùng rác</NuxtLink>
    </div>

    <div v-if="picking" class="acts" role="toolbar" aria-label="Việc với các tấm đã chọn">
      <strong role="status">{{ picked.size ? `Đã chọn ${picked.size} tấm` : 'Bấm vào tấm để chọn' }}</strong>
      <button type="button" class="btn" :disabled="!picked.size || busy" @click="moveSheet?.open()">Chuyển cuộn</button>
      <button type="button" class="btn" :disabled="!picked.size || busy" @click="placeSheet?.open()">Sửa nơi chụp</button>
      <button type="button" class="btn" :disabled="!picked.size || busy" @click="download">Tải ảnh gốc</button>
      <button type="button" class="btn" :disabled="!picked.size || busy" @click="removeMany">Xóa {{ picked.size || '' }} tấm</button>
      <button type="button" class="btn" @click="stop">Thôi chọn</button>
    </div>

    <SheetDialog ref="moveSheet" title="Chuyển sang cuộn khác">
      <form @submit.prevent="move()"><label for="new-reel">Cuộn mới</label><div class="row"><input id="new-reel" v-model="title" class="field" maxlength="40" required placeholder="Huế, mùa sen" autocomplete="off"><button class="btn main" :disabled="busy">Mở cuộn mới</button></div></form>
      <h3>Hoặc cuộn đã có</h3>
      <ul class="targets"><li v-for="r in reels?.filter(v => v.kind === 'auto')" :key="r.id"><button type="button" class="btn" :disabled="busy" @click="move(r.id)">{{ reelTitle(r) }}<span>{{ dateRange(r.first, r.last) }}</span></button></li></ul>
    </SheetDialog>
    <SheetDialog ref="placeSheet" title="Sửa nơi chụp">
      <form @submit.prevent="setPlace"><label for="many-place">Nơi chụp cho {{ picked.size }} tấm</label><input id="many-place" v-model="place" class="field" maxlength="120" autocomplete="off"><button class="btn main save" :disabled="busy">Lưu nơi chụp</button></form>
    </SheetDialog>
    <PhotoViewer ref="viewer" :items="items" :names="names" :me="me?.slot" back="Về kho" :origin="origin" @note="edit?.open($event, 'note')" @edit="edit?.open($event, 'info')" @lifted="lifted = $event" @closed="closed" />
    <MemoryEdit ref="edit" @saved="saved" @remove="remove" />
    <UploadGate ref="gate" /><UploadTray @see="router.push({ path: '/', query: { cuon: $event } })" /><UndoNotice ref="notice" />
  </main>
</template>

<style scoped>
.kho { min-height: 100dvh; background: var(--glass); }
.top { position: sticky; top: 0; z-index: var(--z-nav); display: flex; gap: 8px; align-items: center; padding: calc(12px + env(safe-area-inset-top)) var(--gutter) 12px; background: var(--glass); border-bottom: 1px solid var(--rule); }
.find { flex: 1; min-width: 0; min-height: 44px; padding: 8px 12px; } .jump { width: 190px; min-height: 44px; padding: 8px; font: var(--text-label); }
.rolls { padding: 0; margin: 20px var(--gutter) 140px; }
section { margin-bottom: 44px; scroll-margin-top: 84px; }
.head { display: flex; justify-content: space-between; align-items: end; gap: 16px; margin-bottom: 12px; } h2 { font: var(--text-title); font-stretch: var(--wdth-title); overflow-wrap: anywhere; }
.rolls > h2 { margin-bottom: 16px; }
.soft { color: var(--ink-soft); font: var(--text-small); }
.none { padding: 12vh 0; display: flex; flex-direction: column; align-items: flex-start; gap: 14px; }
.acts { position: fixed; left: 0; right: 0; bottom: 0; z-index: var(--z-sheet); display: flex; gap: 8px; align-items: center; padding: 10px var(--gutter) calc(10px + env(safe-area-inset-bottom)); background: var(--glass); border-top: 1px solid var(--rule-control); }
.acts strong { font: var(--text-label); margin-right: auto; font-variant-numeric: tabular-nums; }
h3 { font: var(--text-label); margin: 24px 0 8px; } .row { display: flex; gap: 8px; flex-wrap: wrap; } .row .field { flex: 1 1 200px; } .save { margin-top: 16px; }
.targets .btn { width: 100%; justify-content: space-between; margin-bottom: 6px; white-space: normal; text-align: left; gap: 12px; } .targets span { font: var(--text-small); color: var(--ink-soft); }
@media (max-width: 760px) {
  .top { flex-wrap: wrap; padding-inline: 12px; } .find { order: 5; flex: 1 1 55%; } .jump { order: 6; flex: 0 1 38%; width: auto; } .top .main { margin-left: auto; } .top .btn { padding: 0 12px; }
  .rolls { margin-inline: 12px; } section { scroll-margin-top: 136px; }
  .acts { flex-wrap: wrap; padding-inline: 12px; } .acts strong { flex: 1 0 100%; } .acts .btn { padding: 0 10px; flex: 1 0 auto; }
}
</style>
