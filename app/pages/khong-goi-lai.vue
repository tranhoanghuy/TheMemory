<script setup lang="ts">
import type { UndoNotice, UploadGate } from '#components'
import type { Memory } from '#shared/types/api'

useHead({ title: 'Những tấm không gợi lại' })
type Page = { items: Memory[], total: number }
const SIZE = 120, api = useApi(), notice = useTemplateRef<InstanceType<typeof UndoNotice>>('notice')
const { data, error, refresh } = await useAsyncData('hidden', () => api<Page>('/api/memories', { query: { hidden: 1, size: SIZE } }), { deep: true })
const items = computed<Slide[]>(() => data.value?.items.map((m, i) => ({ ...m, no: i + 1 })) ?? [])
const years = computed(() => Object.fromEntries(items.value.map(m => [m.id, m.date ? `${Number(m.date.slice(8, 10))}/${Number(m.date.slice(5, 7))}/${m.date.slice(0, 4)}` : 'chưa rõ ngày'])))
const picked = ref(new Set<string>()), busy = ref(false), cols = ref(8), rowH = ref(130), page = useTemplateRef<HTMLElement>('page')
let ro: ResizeObserver | undefined
onMounted(() => { ro = new ResizeObserver(([e]) => { const w = e!.contentRect.width; cols.value = w < 760 ? 3 : Math.max(5, Math.floor(w / 158)); rowH.value = Math.round((w / cols.value - 4) * 2 / 3 + 33) }); ro.observe(page.value!) })
onBeforeUnmount(() => ro?.disconnect())
function toggle(id: string) { const n = new Set(picked.value); n.has(id) ? n.delete(id) : n.add(id); picked.value = n }
async function doing(fn: () => Promise<void>) {
  busy.value = true
  try { await fn() }
  catch (e) { notice.value?.show(say(e)) }
  finally { busy.value = false }
}
const more = () => doing(async () => {
  const p = await $fetch<Page>('/api/memories', { query: { hidden: 1, size: SIZE, from: items.value.length } }), had = new Set(items.value.map(m => m.id))
  data.value = { items: [...data.value!.items, ...p.items.filter(m => !had.has(m.id))], total: p.total }
})
/** all: cả những tấm chưa hiện trên trang */
const wake = (all: boolean) => doing(async () => {
  let ids = [...picked.value]
  if (all) {
    ids = []
    for (;;) { const p = await $fetch<Page>('/api/memories', { query: { hidden: 1, size: SIZE, from: ids.length } }); ids.push(...p.items.map(m => m.id)); if (p.items.length < SIZE) break }
  }
  const r = await recallMany(ids, true)
  picked.value = new Set(); await refresh()
  notice.value?.show(`Sẽ gợi lại ${r.count} tấm cho cả hai người`, r.ids.length ? () => void doing(async () => { await recallMany(r.ids, false); await refresh(); notice.value?.show('Đã thôi gợi lại như cũ') }) : undefined)
})
const gate = useTemplateRef<InstanceType<typeof UploadGate>>('gate')
</script>

<template>
  <main class="bin page" :style="{ '--tile-h': `${rowH}px` }">
    <NuxtLink to="/settings#anh-va-du-lieu" class="link">Về Cài đặt</NuxtLink>
    <h1>Những tấm không gợi lại</h1>
    <div class="soft">
      <p>Các tấm này không hiện trong Ngày này năm xưa, với cả hai người. Ảnh vẫn ở trong kho, và vẫn nằm trên bàn khi cuộn của nó được bày vì lý do khác.</p>
      <p>Thôi gợi lại một cuộn chỉ tính những tấm đang có lúc đó. Ảnh thêm vào sau vẫn được gợi.</p>
    </div>
    <p v-if="error" class="error" role="alert">{{ say(error) }} <button type="button" class="btn" @click="refresh()">Tải lại</button></p>
    <p v-else-if="!items.length">Chưa có tấm nào. Khi được gợi lại một tấm, bạn có thể bấm Đừng gợi lại tấm này.</p>
    <div v-if="items.length" class="acts">
      <button type="button" class="btn" @click="picked = picked.size === items.length ? new Set() : new Set(items.map(m => m.id))">{{ picked.size === items.length ? 'Bỏ chọn hết' : 'Chọn hết' }}</button>
      <button v-if="picked.size" type="button" class="btn main" :disabled="busy" @click="wake(false)">Gợi lại {{ picked.size }} tấm</button>
      <button v-else type="button" class="btn" :disabled="busy" @click="wake(true)">Gợi lại cả {{ data!.total }} tấm</button>
    </div>
    <div ref="page"><ContactSheet :items="items" :cols="cols" picking :picked="picked" :notes="years" @pick="toggle" /></div>
    <div v-if="data && data.total > items.length" class="next"><p>Đang hiện {{ items.length }} trên {{ data.total }} tấm.</p><button type="button" class="btn" :disabled="busy" @click="more">Xem thêm</button></div>
    <UndoNotice ref="notice" />
    <UploadGate ref="gate" /><UploadTray @see="navigateTo({ path: '/', query: { cuon: $event } })" />
    <MainNav @add="gate?.pick()" />
  </main>
</template>

<style scoped>
.bin { background: var(--glass); }
h1 { margin: 8px 0 4px; } .soft { color: var(--ink-soft); margin-bottom: 16px; max-width: 68ch; } .soft p + p { margin-top: 6px; } .acts { display: flex; flex-wrap: wrap; gap: 8px; margin: 12px 0 16px; min-height: 44px; } .next { margin-top: 20px; display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
</style>
