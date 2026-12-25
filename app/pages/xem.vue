<script setup lang="ts">
import type { PhotoViewer } from '#components'
import type { SharedPage } from '#shared/types/api'

// Mã nằm sau dấu # nên không lọt vào log máy chủ
useHead({ title: 'Ảnh được chia sẻ', meta: [{ name: 'referrer', content: 'no-referrer' }] })
const items = ref<Slide[]>([]), info = ref<SharedPage | null>(null), error = ref(''), busy = ref(true), lifted = ref<string | null>(null)
const viewer = useTemplateRef<InstanceType<typeof PhotoViewer>>('viewer'), page = useTemplateRef<HTMLElement>('page'), cols = ref(6), rowH = ref(130)
let ro: ResizeObserver | undefined
async function load() {
  busy.value = true; error.value = ''
  try {
    const r = await $fetch<SharedPage>('/api/shares/view', { method: 'POST', body: { token: location.hash.slice(1), from: items.value.length } })
    info.value = r
    items.value = [...items.value, ...r.items.map((m, i) => ({ ...m, no: items.value.length + i + 1, place: null, alt: m.film ? 'Vài khung hình từ một video' : null, by: 0 as const, notes: [], favorite: false }))]
  }
  catch (e) { error.value = say(e) }
  finally { busy.value = false }
}
function origin(id: string) {
  const el = document.querySelector<HTMLElement>(`.tile[data-id="${id}"] .shot`), m = items.value.find(v => v.id === id)
  if (!el || !m) return null
  el.scrollIntoView({ block: 'nearest', behavior: 'instant' })
  const r = el.getBoundingClientRect(), k = Math.min(r.width / m.w, r.height / m.h)
  return { cx: r.left + r.width / 2, cy: r.top + r.height / 2, w: m.w * k, h: m.h * k, tilt: 0, mount: 0 }
}
onMounted(() => {
  void load()
  ro = new ResizeObserver(([e]) => { const w = e!.contentRect.width; cols.value = w < 760 ? 2 : Math.max(3, Math.floor(w / 230)); rowH.value = Math.round((w / cols.value - 4) * 2 / 3 + 33) }); ro.observe(page.value!)
})
onBeforeUnmount(() => ro?.disconnect())
</script>

<template>
  <main class="see" :style="{ '--tile-h': `${rowH}px` }">
    <template v-if="info"><h1>{{ info.title }}</h1><p class="soft">{{ info.by }} chia sẻ {{ info.total }} tấm với bạn. Chạm vào ảnh để xem lớn. Link còn dùng được {{ info.days }} ngày.</p></template>
    <h1 v-else-if="error">Không xem được</h1>
    <p v-if="error" role="alert">{{ error }}</p>
    <p v-else-if="busy && !info">Đang lấy ảnh</p>
    <div ref="page"><ContactSheet :items="items" :cols="cols" :picking="false" :picked="new Set()" :hidden="lifted" @open="viewer?.open($event)" /></div>
    <button v-if="info && items.length < info.total" type="button" class="btn" :disabled="busy" @click="load">Xem tiếp</button>
    <PhotoViewer ref="viewer" :items="items" :names="[]" back="Đóng ảnh" :origin="origin" @lifted="lifted = $event" />
  </main>
</template>

<style scoped>
.see { min-height: 100dvh; background: var(--table-light), var(--glass); padding: calc(28px + env(safe-area-inset-top)) var(--gutter) 60px; }
.soft { color: var(--ink-soft); margin: 4px 0 20px; } .see > .btn { margin-top: 20px; }
</style>
