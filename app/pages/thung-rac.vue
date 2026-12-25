<script setup lang="ts">
import type { SheetDialog, UndoNotice, UploadGate } from '#components'
import type { Memory } from '#shared/types/api'

useHead({ title: 'Thùng rác' })
type Gone = Slide & { deleted: string, purging: boolean }
const api = useApi(), notice = useTemplateRef<InstanceType<typeof UndoNotice>>('notice'), sure = useTemplateRef<InstanceType<typeof SheetDialog>>('sure')
const { data, error, refresh } = await useAsyncData('trash', () => api<{ items: (Memory & { deleted: string, purging: boolean })[], total: number, purging: number }>('/api/memories', { query: { trash: 1, size: 120 } }))
// Tấm xóa dở có thể đã mất tệp ảnh, nên chỉ hiện bản mờ lưu trong dữ liệu
const items = computed<Gone[]>(() => data.value?.items.map((m, i) => ({ ...m, no: i + 1, sm: m.purging ? m.blur : m.sm })) ?? [])
const left = computed(() => Object.fromEntries(items.value.map(m => [m.id, m.purging ? 'đang xóa dở' : `còn ${Math.max(0, 30 - Math.floor((Date.now() - Date.parse(m.deleted)) / 864e5))} ngày`])))
const picked = ref(new Set<string>()), busy = ref(false), cols = ref(8), rowH = ref(130), page = useTemplateRef<HTMLElement>('page')
let ro: ResizeObserver | undefined
onMounted(() => { ro = new ResizeObserver(([e]) => { const w = e!.contentRect.width; cols.value = w < 760 ? 3 : Math.max(5, Math.floor(w / 158)); rowH.value = Math.round((w / cols.value - 4) * 2 / 3 + 33) }); ro.observe(page.value!) })
onBeforeUnmount(() => ro?.disconnect())
function toggle(id: string) { const n = new Set(picked.value); n.has(id) ? n.delete(id) : n.add(id); picked.value = n }
/** Tấm đang xóa dở chỉ còn xóa tiếp được */
const savable = computed(() => items.value.filter(m => picked.value.has(m.id) && !m.purging).map(m => m.id))
async function act(what: 'restore' | 'purge') {
  busy.value = true
  const ids = what === 'restore' ? savable.value : [...picked.value]
  try {
    const { count, failed = 0, purging = 0 } = await $fetch<{ count: number, failed?: number, purging?: number }>('/api/memories/bulk', { method: 'POST', body: { do: what, ids } })
    picked.value = new Set(); await refresh()
    const twin = what === 'restore' ? ids.length - count - purging : 0
    notice.value?.show([what === 'purge' ? `Đã xóa hẳn ${count} tấm` : `Đã khôi phục ${count} tấm`, failed && `${failed} tấm chưa xóa được, web sẽ tự thử lại`, twin > 0 && `${twin} tấm đã có bản y hệt trong kho`, purging && `${purging} tấm đang xóa hẳn nên không khôi phục được`].filter(Boolean).join('. '))
  }
  catch (e) { notice.value?.show(say(e)) }
  finally { busy.value = false; sure.value?.close() }
}
const gate = useTemplateRef<InstanceType<typeof UploadGate>>('gate')
</script>

<template>
  <main class="bin page" :style="{ '--tile-h': `${rowH}px` }">
    <NuxtLink to="/kho" class="link">Về Kho phim</NuxtLink>
    <h1>Thùng rác</h1>
    <p class="soft">Tấm đã xóa nằm đây 30 ngày rồi mất hẳn khỏi web, cả ảnh gốc. Nếu hai đứa có bản sao lưu riêng, ảnh vẫn còn trong đó.</p>
    <p v-if="data?.purging" role="status">{{ data.purging }} tấm chưa xóa xong. Web tự thử lại vài giờ một lần, hoặc bạn chọn rồi bấm Xóa hẳn lần nữa. Tấm xóa dở thì không khôi phục được.</p>
    <p v-if="error" class="error" role="alert">{{ say(error) }}</p>
    <p v-else-if="!items.length">Thùng rác đang trống.</p>
    <div class="acts">
      <button v-if="items.length" type="button" class="btn" @click="picked = picked.size === items.length ? new Set() : new Set(items.map(m => m.id))">{{ picked.size === items.length ? 'Bỏ chọn hết' : 'Chọn hết' }}</button>
      <template v-if="picked.size"><button v-if="savable.length" type="button" class="btn main" :disabled="busy" @click="act('restore')">Khôi phục {{ savable.length }} tấm</button><button type="button" class="btn risk" :disabled="busy" @click="sure?.open()">Xóa hẳn {{ picked.size }} tấm</button></template>
    </div>
    <div ref="page"><ContactSheet :items="items" :cols="cols" picking :picked="picked" :notes="left" @pick="toggle" /></div>
    <p v-if="data && data.total > items.length" class="soft">Đang hiện {{ items.length }} trên {{ data.total }} tấm. Dọn bớt để thấy phần còn lại.</p>
    <SheetDialog ref="sure" title="Xóa hẳn?"><p>{{ picked.size }} tấm này sẽ mất hẳn khỏi web, cả ảnh gốc, và không khôi phục được. Nếu hai đứa có bản sao lưu riêng, ảnh vẫn còn trong đó.</p><button type="button" class="btn risk go" :disabled="busy" @click="act('purge')">Xóa hẳn {{ picked.size }} tấm</button></SheetDialog>
    <UndoNotice ref="notice" />
    <UploadGate ref="gate" /><UploadTray @see="navigateTo({ path: '/', query: { cuon: $event } })" />
    <MainNav @add="gate?.pick()" />
  </main>
</template>

<style scoped>
.bin { background: var(--glass); }
h1 { margin: 8px 0 4px; } .soft { color: var(--ink-soft); margin-bottom: 16px; } .acts { display: flex; flex-wrap: wrap; gap: 8px; margin: 12px 0 16px; min-height: 44px; } .go { margin-top: 20px; }
</style>
