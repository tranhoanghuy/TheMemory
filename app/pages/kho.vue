<script setup lang="ts">
import type { MemoryEdit, PhotoViewer, ReelSection, ShareSheet, SheetDialog, UndoNotice, UploadGate } from '#components'
import type { Memory, ReelInfo } from '#shared/types/api'

useHead({ title: 'Kho phim' })
const route = useRoute(), router = useRouter(), api = useApi(), me = useMe()
const { arrivals } = useUploads()
const viewer = useTemplateRef<InstanceType<typeof PhotoViewer>>('viewer'), edit = useTemplateRef<InstanceType<typeof MemoryEdit>>('edit')
const notice = useTemplateRef<InstanceType<typeof UndoNotice>>('notice'), gate = useTemplateRef<InstanceType<typeof UploadGate>>('gate')
const moveSheet = useTemplateRef<InstanceType<typeof SheetDialog>>('moveSheet'), placeSheet = useTemplateRef<InstanceType<typeof SheetDialog>>('placeSheet'), restSheet = useTemplateRef<InstanceType<typeof SheetDialog>>('restSheet'), shareSheet = useTemplateRef<InstanceType<typeof ShareSheet>>('shareSheet')
const sections = new Map<string, InstanceType<typeof ReelSection>>()
function keepSection(id: string, el: unknown) { if (el) sections.set(id, el as InstanceType<typeof ReelSection>); else sections.delete(id) }
const names = computed(() => [0, 1].map(s => me.value?.people?.find(p => p.slot === s)?.name ?? 'Người ấy'))

const { data: reels, error, refresh } = await useAsyncData<ReelInfo[]>('reels', () => api<ReelInfo[]>('/api/reels'))
const version = ref(0)
async function renew() { await refresh(); if (filtering.value) await search(); version.value++ }

/* Bề ngang quyết định số cột */
const page = useTemplateRef<HTMLElement>('page')
const cols = ref(8), rowH = ref(130)
let ro: ResizeObserver | undefined, timer = 0, wide = 0
/** 1 là thưa, 4 là rất dày */
const dense = ref(2)
function fit() {
  if (!wide) return
  cols.value = wide < 760 ? [2, 3, 4, 6][dense.value - 1]! : Math.max(3, Math.floor(wide / [230, 158, 112, 76][dense.value - 1]!))
  rowH.value = Math.round((wide / cols.value - 4) * 2 / 3 + 33)
}
watch(dense, () => { fit(); try { localStorage.setItem('dense', String(dense.value)) } catch { /* chế độ riêng tư */ } })
function slash(e: KeyboardEvent) { if (e.key === '/' && !(e.target as HTMLElement).closest('input, textarea, select, dialog')) { e.preventDefault(); document.querySelector<HTMLElement>('.find')?.focus() } }
onMounted(() => {
  ro = new ResizeObserver(([e]) => {
    wide = e!.contentRect.width; fit()
  })
  ro.observe(page.value!)
  addEventListener('keydown', slash)
  try { dense.value = clamp(Number(localStorage.getItem('dense')) || 2, 1, 4) } catch { /* chế độ riêng tư */ }
})
onBeforeUnmount(() => { ro?.disconnect(); clearTimeout(timer); removeEventListener('keydown', slash) })
watch(arrivals, () => { clearTimeout(timer); timer = window.setTimeout(renew, 900) })

/* Tìm và lọc */
const year = ref(''), kind = ref(''), by = ref(''), fav = ref(false), bare = ref(false)
const filters = computed(() => Object.fromEntries(Object.entries({ nam: year.value, loai: kind.value, ai: by.value, thich: fav.value ? '1' : '', trong: bare.value ? '1' : '' }).filter(e => e[1])))
const filtering = ref(false)
/** Điện thoại chỉ để Lọc và Yêu thích, phần còn lại mở ra khi cần */
const sifting = ref(false), inSift = computed(() => Object.keys(filters.value).filter(k => k !== 'thich').length)
watch(filters, () => void search())
function clearAll() { typed.value = ''; year.value = kind.value = by.value = ''; fav.value = bare.value = false }
const typed = ref(String(route.query.tim ?? '')), term = ref(''), found = ref(0), foundKind = ref('tấm'), searching = ref(false)
async function search() {
  const t = typed.value.trim()
  if (!t && !Object.keys(filters.value).length) { term.value = ''; filtering.value = false; return }
  searching.value = true
  try { found.value = (await $fetch<{ total: number }>('/api/memories', { query: { ...filters.value, q: t, size: 1 } })).total; term.value = t; foundKind.value = { video: 'video', photo: 'ảnh' }[kind.value] ?? 'tấm'; filtering.value = true; version.value++ }
  catch (e) { notice.value?.show(say(e)) }
  finally { searching.value = false }
}
let wait = 0
watch(typed, () => { clearTimeout(wait); wait = window.setTimeout(() => { void router.replace({ query: typed.value.trim() ? { tim: typed.value.trim() } : {} }); void search() }, 300) })
onMounted(() => { if (typed.value) void search() })
const jump = (e: Event) => { const s = e.target as HTMLSelectElement; document.getElementById(`r-${s.value}`)?.scrollIntoView({ block: 'start' }); s.value = '' }
const allYears = computed(() => [...new Set((reels.value ?? []).flatMap(r => r.first ? Array.from({ length: Number(r.last!.slice(0, 4)) - Number(r.first.slice(0, 4)) + 1 }, (_, i) => String(Number(r.first!.slice(0, 4)) + i)) : []))].sort().reverse())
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
async function pickAll(id: string) { const all = await sections.get(id)!.everything(); picking.value = true; picked.value = new Set([...picked.value, ...all.map(m => m.id)]) }
function stop() { picking.value = false; picked.value = new Set(); anchor = '' }
/** Mỗi lượt gửi tối đa 500 tấm. Riêng chuyển cuộn đi trọn một lượt: được hết hoặc không tấm nào, nên bấm lại không sinh cuộn trùng tên. */
let was: unknown[] = []
async function bulk(body: Record<string, unknown>, only?: string[]) {
  const ids = only ?? [...picked.value], step = body.do === 'move' ? 20000 : 500
  let done = 0
  busy.value = true
  let last: { reelId?: string, was?: unknown } = {}
  was = []
  try {
    for (let i = 0; i < ids.length; i += step) { last = await $fetch('/api/memories/bulk', { method: 'POST', body: { ...body, ...(last.reelId ? { reel: last.reelId } : {}), ids: ids.slice(i, i + step) } }); if (last.was) was.unshift(last.was); done = Math.min(i + step, ids.length) }
    if (!only) stop() // hoàn tác thì giữ nguyên những tấm đang chọn dở
    await renew(); return true
  }
  catch (e) {
    // Các lượt trước đã xong: bỏ chọn những tấm đó để bấm lại chỉ làm nốt phần còn lại, và vẫn mời hoàn tác
    const text = done ? `Mới xong ${done} trên ${ids.length} tấm. ${say(e)}` : say(e), did = ids.slice(0, done)
    if (done && !only) picked.value = new Set(ids.slice(done))
    if (done && was.length) undoable(text)
    else notice.value?.show(text, done && body.do === 'delete' ? () => void bulk({ do: 'restore' }, did) : undefined)
    await renew(); return false
  }
  finally { busy.value = false }
}
async function removeMany() {
  const ids = [...picked.value]
  if (await bulk({ do: 'delete' })) notice.value?.show(`Đã xóa ${ids.length} tấm`, () => void bulk({ do: 'restore' }, ids))
}
/** Báo đã xong và mời hoàn tác; trả về theo thứ tự ngược với lúc sửa */
function undoable(text: string) {
  const back = [...was]
  const undo = async () => {
    try { for (; back.length; back.shift()) await $fetch('/api/memories/bulk', { method: 'POST', body: { do: 'back', was: back[0] } }); notice.value?.show('Đã trả về như cũ') }
    catch (e) { notice.value?.show(say(e), undo) } // hỏng giữa chừng thì bấm lại để trả nốt
    await renew()
  }
  notice.value?.show(text, undo)
}
async function hush() {
  busy.value = true
  try {
    const r = await recallMany([...picked.value], false)
    stop()
    notice.value?.show(hiddenText(r), r.ids.length ? () => void recallMany(r.ids, true).then(() => notice.value?.show('Đã gợi lại như cũ'), e => notice.value?.show(say(e))) : undefined)
  }
  catch (e) { notice.value?.show(say(e)) }
  finally { busy.value = false }
}
const title = ref(''), place = ref(''), day = ref('')
async function move(reel?: string) { const n = picked.value.size; if (await bulk({ do: 'move', ...(reel ? { reel } : { title: title.value }) })) { moveSheet.value?.close(); title.value = ''; undoable(`Đã chuyển ${n} tấm`) } }
async function setPlace() { const n = picked.value.size; if (await bulk({ do: 'place', place: place.value })) { placeSheet.value?.close(); place.value = ''; undoable(`Đã sửa nơi chụp của ${n} tấm`) } }
async function setDay() { const n = picked.value.size; if (await bulk({ do: 'date', date: day.value })) { placeSheet.value?.close(); day.value = ''; undoable(`Đã sửa ngày của ${n} tấm`) } }
/* Đặt tên ngay tại cuộn */
const nameSheet = useTemplateRef<InstanceType<typeof SheetDialog>>('nameSheet'), naming = ref<ReelInfo | null>(null), newName = ref('')
async function setName() {
  busy.value = true
  try { await $fetch(`/api/reels/${naming.value!.id}`, { method: 'PATCH', body: { title: newName.value } }); await refresh(); nameSheet.value?.close(); notice.value?.show('Đã đặt tên cuộn') }
  catch (e) { notice.value?.show(say(e)) }
  finally { busy.value = false }
}
function share() {
  if (picked.value.size > 500) return notice.value?.show('Mỗi link chia sẻ được tối đa 500 tấm. Bỏ bớt rồi thử lại.')
  shareSheet.value?.open([...picked.value])
}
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
async function like(m: Slide) {
  const favorite = !m.favorite
  saved({ ...m, favorite }) // khoanh ngay dưới tay, hỏng thì trả lại
  try { await $fetch(`/api/memories/${m.id}`, { method: 'PATCH', body: { favorite } }) }
  catch (e) { saved(m); notice.value?.show(say(e)) }
}
function saved(m: Memory) {
  if (items.value.find(v => v.id === m.id)?.date !== m.date) stale = true // đổi ngày thì có thể đổi cả cuộn
  items.value = items.value.map(v => v.id === m.id ? { ...m, no: v.no } : v)
  for (const s of sections.values()) s.patch(m)
}
async function closed(id: string) {
  if (stale) { stale = false; await renew() }
  await nextTick(); document.querySelector<HTMLElement>(`.tile[data-id="${id}"]`)?.focus({ preventScroll: true })
}
async function remove(m: Slide) { viewer.value?.close(); if (await bulk({ do: 'delete' }, [m.id])) notice.value?.show('Đã xóa tấm này', () => void bulk({ do: 'restore' }, [m.id])) }
const list = computed(() => filtering.value ? [] : reels.value ?? [])
</script>

<template>
  <main class="kho" :style="{ '--tile-h': `${rowH}px` }">
    <header class="top">
      <input v-model="typed" type="search" class="field find" placeholder="Tìm nơi chụp, ghi chú, tháng 3 2024" aria-label="Tìm trong kho phim" enterkeyhint="search">
      <select v-if="reels && reels.length > 1 && !filtering" class="field jump desk-only" aria-label="Tới cuộn" @change="jump">
        <option value="">Tới cuộn</option>
        <optgroup v-for="[y, rs] in years" :key="y" :label="y"><option v-for="r in rs" :key="r.id" :value="r.id">{{ reelTitle(r) }}, {{ countOf(r) }}</option></optgroup>
      </select>
      <button type="button" class="btn" :aria-pressed="picking" @click="picking ? stop() : picking = true">Chọn nhiều</button>
    </header>
    <TimeRail v-if="list.length > 1" :reels="list" />

    <div ref="page" class="rolls">
      <h1 class="sr-only">Kho phim</h1>
      <div v-if="reels?.length" class="tools">
      <div class="sift" :class="{ all: sifting }" role="group" aria-label="Lọc">
        <button type="button" class="btn only-phone" :aria-expanded="sifting" @click="sifting = !sifting">{{ sifting ? 'Thu bộ lọc' : inSift ? `Lọc, ${inSift}` : 'Lọc' }}</button>
        <select v-model="year" class="field" aria-label="Năm"><option value="">Mọi năm</option><option v-for="y in allYears" :key="y" :value="y">{{ y }}</option></select>
        <select v-model="kind" class="field" aria-label="Loại"><option value="">Ảnh và video</option><option value="photo">Chỉ ảnh</option><option value="video">Chỉ video</option></select>
        <select v-if="(me?.people?.length ?? 0) > 1" v-model="by" class="field" aria-label="Người tải lên"><option value="">Cả hai</option><option v-for="p in me!.people" :key="p.slot" :value="String(p.slot)">{{ p.name }} thêm</option></select>
        <button type="button" class="btn always" :aria-pressed="fav" @click="fav = !fav">Yêu thích</button>
        <button type="button" class="btn" :aria-pressed="bare" @click="bare = !bare">Chưa có ghi chú</button>
      </div>
      <label class="dense" :class="{ all: sifting }">Thưa <input v-model.number="dense" type="range" min="1" max="4" aria-label="Mật độ lưới, từ thưa đến dày"> Dày</label>
      </div>
      <p class="seek" role="status"><span v-if="searching">Đang tìm</span></p>
      <div v-if="error" class="none"><p>{{ say(error) }}</p><button type="button" class="btn" @click="refresh()">Tải lại</button></div>
      <template v-else-if="filtering">
        <h2 role="status">{{ found ? `${found} ${foundKind} khớp${term ? ` “${term}”` : ' bộ lọc'}` : `Không có ${foundKind} nào khớp${term ? ` “${term}”` : ' bộ lọc'}` }}</h2>
        <p v-if="!found" class="soft">Thử tên nơi chụp, một chữ trong ghi chú, hoặc tháng và năm. Không cần gõ dấu.</p>
        <button v-if="!found" type="button" class="btn" @click="clearAll">Bỏ tìm và lọc</button>
        <ReelSection v-else :ref="el => keepSection('tim', el)" :source="{ ...filters, q: term }" :total="found" :cols="cols" :row-h="rowH" :picking="picking" :picked="picked" :hidden="lifted" :version="version" @open="open" @more="more" @pick="pick" />
      </template>
      <div v-else-if="!reels?.length" class="none"><h2>Kho chưa có cuộn nào</h2><p>Thêm vài tấm, ảnh cùng một dịp sẽ tự vào chung một cuộn.</p><button type="button" class="btn main" @click="gate?.pick()">Thêm ảnh</button></div>
      <section v-for="r in list" :id="`r-${r.id}`" :key="r.id" :aria-labelledby="`h-${r.id} d-${r.id}`">
        <div class="head">
          <div><h2 :id="`h-${r.id}`">{{ reelTitle(r) }}</h2><p :id="`d-${r.id}`" class="soft">{{ [reelWhen(r), countOf(r)].filter(Boolean).join(', ') }}</p>
            <button v-if="!r.title && r.kind === 'auto' && !picking" type="button" class="name" :aria-label="`Đặt tên cuộn ${reelTitle(r)}`" @click="naming = r; newName = ''; nameSheet?.open()">Đặt tên cuộn</button></div>
          <button v-if="picking" type="button" class="btn" @click="pickAll(r.id)">Chọn cả cuộn</button>
          <NuxtLink v-else :to="{ path: '/', query: { cuon: r.id } }" class="btn">Bày lên bàn</NuxtLink>
        </div>
        <ReelSection :ref="el => keepSection(r.id, el)" :source="{ reel: r.id }" :total="r.total" :cols="cols" :row-h="rowH" :picking="picking" :picked="picked" :hidden="lifted" :version="version" @open="open" @more="more" @pick="pick" />
      </section>
      <NuxtLink v-if="!filtering" to="/thung-rac" class="btn">Thùng rác</NuxtLink>
    </div>

    <div v-if="picking" class="acts" role="toolbar" aria-label="Việc với các tấm đã chọn">
      <strong role="status">{{ picked.size ? `Đã chọn ${picked.size} tấm` : 'Bấm vào tấm để chọn' }}</strong>
      <button type="button" class="btn" @click="stop">Thôi chọn</button>
      <button type="button" class="btn rest" :disabled="!picked.size || busy" @click="restSheet?.open()">Việc khác</button><i aria-hidden="true" />
      <button type="button" class="btn" :disabled="!picked.size || busy" @click="moveSheet?.open()">Chuyển cuộn</button>
      <button type="button" class="btn" :disabled="!picked.size || busy" @click="share">Chia sẻ</button>
      <button type="button" class="btn" :disabled="!picked.size || busy" @click="removeMany">Xóa {{ picked.size || '' }} tấm</button>
    </div>
    <SheetDialog ref="restSheet" :title="`Việc khác với ${picked.size} tấm`">
      <!-- Đóng trước khi mở hộp kế tiếp, để đóng hộp đó thì tiêu điểm về nút Việc khác -->
      <div class="others" @click.capture="restSheet?.close()">
        <button type="button" class="btn" :disabled="busy" @click="placeSheet?.open()">Sửa ngày, nơi chụp</button>
        <button type="button" class="btn" :disabled="busy" @click="download">Tải ảnh gốc</button>
        <button type="button" class="btn" :disabled="busy" @click="hush">Đừng gợi lại</button>
      </div>
    </SheetDialog>

    <SheetDialog ref="moveSheet" title="Chuyển sang cuộn khác">
      <form @submit.prevent="move()"><label for="new-reel">Cuộn mới</label><div class="row"><input id="new-reel" v-model="title" class="field" maxlength="40" required placeholder="Huế, mùa sen" autocomplete="off"><button class="btn main" :disabled="busy">Mở cuộn mới</button></div></form>
      <h3>Hoặc cuộn đã có</h3>
      <ul class="targets"><li v-for="r in reels?.filter(v => v.kind === 'auto')" :key="r.id"><button type="button" class="btn" :disabled="busy" @click="move(r.id)">{{ reelTitle(r) }}<span>{{ reelWhen(r) }}</span></button></li></ul>
    </SheetDialog>
    <SheetDialog ref="nameSheet" title="Đặt tên cuộn">
      <form @submit.prevent="setName"><label for="roll-name">{{ naming ? `Tên cho cuộn ${reelTitle(naming)}` : '' }}</label><input id="roll-name" v-model="newName" class="field" maxlength="40" required placeholder="Huế, mùa sen" autocomplete="off"><button class="btn main save" :disabled="busy">Lưu tên cuộn</button></form>
    </SheetDialog>
    <SheetDialog ref="placeSheet" :title="`Sửa ${picked.size} tấm`">
      <form class="day" @submit.prevent="setDay"><label for="many-day">Ngày chụp, giờ của từng tấm giữ nguyên</label><input id="many-day" v-model="day" class="field" type="date" min="1900-01-01" required><button class="btn save" :disabled="busy">Lưu ngày chụp</button></form>
      <form @submit.prevent="setPlace"><label for="many-place">Nơi chụp</label><input id="many-place" v-model="place" class="field" maxlength="120" autocomplete="off"><button class="btn save" :disabled="busy">Lưu nơi chụp</button></form>
    </SheetDialog>
    <PhotoViewer ref="viewer" :items="items" :names="names" :me="me?.slot" back="Về kho" :origin="origin" @note="edit?.open($event, 'note')" @edit="edit?.open($event, 'info')" @like="like" @patch="saved" @share="shareSheet?.open([$event.id])" @remove="remove" @lifted="lifted = $event" @closed="closed" />
    <MemoryEdit ref="edit" @saved="saved" @remove="remove" />
    <UploadGate ref="gate" /><UploadTray @see="router.push({ path: '/', query: { cuon: $event } })" /><UndoNotice ref="notice" /><ShareSheet ref="shareSheet" />
    <MainNav :calm="!reels?.length" @add="gate?.pick()" />
  </main>
</template>

<style scoped>
.kho { min-height: 100dvh; padding-top: var(--bar); background: var(--glass); }
.top { position: sticky; top: var(--bar); z-index: var(--z-nav); display: flex; gap: 8px; align-items: center; padding: 12px var(--gutter); background: var(--glass); border-bottom: 1px solid var(--rule); }
.find { flex: 1; min-width: 0; min-height: 44px; padding: 8px 12px; } .jump { width: 190px; min-height: 44px; padding: 8px; font: var(--text-label); }
.rolls { padding: 0; margin: 20px max(var(--gutter), 52px) 140px var(--gutter); }
.tools { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px 24px; margin-bottom: 44px; }
.sift { min-width: 0; display: flex; gap: 8px; overflow-x: auto; scrollbar-width: none; padding: 4px; margin: -4px; } .sift .btn { flex: none; } .sift .field { width: auto; flex: none; min-height: 44px; padding: 8px 10px; font: var(--text-label); }
.dense { display: flex; gap: 10px; align-items: center; margin: 0 0 0 auto; min-height: 44px; font: var(--text-small); } .dense input { width: 130px; height: 44px; accent-color: var(--ink); }
.seek span { position: fixed; left: 50%; top: 40%; transform: translateX(-50%); z-index: var(--z-nav); padding: 10px 16px; background: var(--ink); color: var(--glass); font: var(--text-label); border-radius: var(--radius-control); animation: late 1ms 300ms backwards; } @keyframes late { from { visibility: hidden; } }
.name { min-height: 44px; border: 0; padding: 0; background: none; color: var(--ink); font: var(--text-label); text-decoration: underline; text-underline-offset: 4px; cursor: pointer; }
.only-phone { display: none; }
@media (max-width: 760px) { .only-phone { display: inline-flex; } .sift { flex-wrap: wrap; } .sift:not(.all) > :not(.only-phone, .always), .dense:not(.all) { display: none; } }
section { margin-bottom: 44px; scroll-margin-top: calc(84px + var(--bar)); }
.head { display: flex; justify-content: space-between; align-items: end; gap: 16px; margin-bottom: 12px; } h2 { font: var(--text-title); font-stretch: var(--wdth-title); overflow-wrap: anywhere; }
.rolls > h2 { margin-bottom: 16px; }
.soft { color: var(--ink-soft); font: var(--text-small); }
.none { padding: 12vh 0; display: flex; flex-direction: column; align-items: flex-start; gap: 14px; }
.rest { margin-left: auto; }
.acts { position: fixed; left: 0; right: 0; bottom: 0; z-index: var(--z-sheet); display: flex; gap: 8px; align-items: center; padding: 10px var(--gutter) calc(10px + env(safe-area-inset-bottom)); background: var(--glass); border-top: 1px solid var(--rule-control); }
.others { display: grid; gap: 8px; }
.acts strong { font: var(--text-label); margin-right: 8px; font-variant-numeric: tabular-nums; }
.day { padding-bottom: 20px; border-bottom: 1px solid var(--rule); } h3 { font: var(--text-label); margin: 24px 0 8px; } .row { display: flex; gap: 8px; flex-wrap: wrap; } .row .field { flex: 1 1 200px; } .save { margin-top: 16px; }
.targets .btn { width: 100%; justify-content: space-between; margin-bottom: 6px; white-space: normal; text-align: left; gap: 12px; } .targets span { font: var(--text-small); color: var(--ink-soft); }
@media (max-width: 760px) {
  .top { padding: calc(12px + env(safe-area-inset-top)) 12px 12px; } .top .btn { padding: 0 12px; }
  .rolls { margin-inline: 12px 48px; }
  .acts { flex-wrap: wrap; padding-inline: 12px; } .acts strong { flex: 1 1 0; min-width: 0; margin: 0; } .acts i { flex: 0 0 100%; } .acts .btn { padding: 0 10px; } .acts i ~ .btn { flex: 1 0 auto; }
}
</style>
