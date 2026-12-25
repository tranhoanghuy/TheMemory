<script setup lang="ts">
import type { SheetDialog, UndoNotice } from '#components'
import type { Memory } from '#shared/types/api'

useHead({ title: 'Thùng rác' })
type Gone = Slide & { deleted: string }
const api = useApi(), notice = useTemplateRef<InstanceType<typeof UndoNotice>>('notice'), sure = useTemplateRef<InstanceType<typeof SheetDialog>>('sure')
const { data, error, refresh } = await useAsyncData('trash', () => api<{ items: (Memory & { deleted: string })[], total: number }>('/api/memories', { query: { trash: 1, size: 120 } }))
const items = computed<Gone[]>(() => data.value?.items.map((m, i) => ({ ...m, no: i + 1 })) ?? [])
const left = computed(() => Object.fromEntries(items.value.map(m => [m.id, `còn ${Math.max(0, 30 - Math.floor((Date.now() - Date.parse(m.deleted)) / 864e5))} ngày`])))
const picked = ref(new Set<string>()), busy = ref(false), cols = ref(8), rowH = ref(130), page = useTemplateRef<HTMLElement>('page')
let ro: ResizeObserver | undefined
onMounted(() => { ro = new ResizeObserver(([e]) => { const w = e!.contentRect.width; cols.value = w < 760 ? 3 : Math.max(5, Math.floor(w / 158)); rowH.value = Math.round((w / cols.value - 4) * 2 / 3 + 33) }); ro.observe(page.value!) })
onBeforeUnmount(() => ro?.disconnect())
function toggle(id: string) { const n = new Set(picked.value); n.has(id) ? n.delete(id) : n.add(id); picked.value = n }
async function act(what: 'restore' | 'purge') {
  busy.value = true
  const ids = [...picked.value]
  try {
    const { count } = await $fetch<{ count: number }>('/api/memories/bulk', { method: 'POST', body: { do: what, ids } })
    picked.value = new Set(); await refresh()
    notice.value?.show(what === 'purge' ? `Đã xóa hẳn ${count} tấm` : count < ids.length ? `Đã khôi phục ${count} tấm. ${ids.length - count} tấm đã có bản y hệt trong kho.` : `Đã khôi phục ${count} tấm`)
  }
  catch (e) { notice.value?.show(say(e)) }
  finally { busy.value = false; sure.value?.close() }
}
</script>

<template>
  <main class="bin" :style="{ '--tile-h': `${rowH}px` }">
    <NuxtLink to="/kho" class="btn">Kho phim</NuxtLink>
    <h1>Thùng rác</h1>
    <p class="soft">Tấm đã xóa nằm đây 30 ngày rồi mất hẳn, cả ảnh gốc.</p>
    <p v-if="error" class="error" role="alert">{{ say(error) }}</p>
    <p v-else-if="!items.length">Thùng rác đang trống.</p>
    <div class="acts">
      <button v-if="items.length" type="button" class="btn" @click="picked = picked.size === items.length ? new Set() : new Set(items.map(m => m.id))">{{ picked.size === items.length ? 'Bỏ chọn hết' : 'Chọn hết' }}</button>
      <template v-if="picked.size"><button type="button" class="btn main" :disabled="busy" @click="act('restore')">Khôi phục {{ picked.size }} tấm</button><button type="button" class="btn" :disabled="busy" @click="sure?.open()">Xóa hẳn {{ picked.size }} tấm</button></template>
    </div>
    <div ref="page"><ContactSheet :items="items" :cols="cols" picking :picked="picked" :notes="left" @pick="toggle" /></div>
    <p v-if="data && data.total > items.length" class="soft">Đang hiện {{ items.length }} trên {{ data.total }} tấm. Dọn bớt để thấy phần còn lại.</p>
    <SheetDialog ref="sure" title="Xóa hẳn?"><p>{{ picked.size }} tấm này và ảnh gốc sẽ mất hẳn, không lấy lại được.</p><button type="button" class="btn main go" :disabled="busy" @click="act('purge')">Xóa hẳn {{ picked.size }} tấm</button></SheetDialog>
    <UndoNotice ref="notice" />
  </main>
</template>

<style scoped>
.bin { min-height: 100dvh; background: var(--glass); padding: calc(16px + env(safe-area-inset-top)) var(--gutter) 60px; }
h1 { margin: 28px 0 4px; } .soft { color: var(--ink-soft); margin-bottom: 16px; } .acts { display: flex; flex-wrap: wrap; gap: 8px; margin: 12px 0 16px; min-height: 44px; } .go { margin-top: 20px; }
</style>
