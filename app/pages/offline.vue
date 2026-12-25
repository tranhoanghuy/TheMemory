<script setup lang="ts">
import type { PhotoViewer } from '#components'

useHead({ title: 'Đang ngoại tuyến' })
const items = ref<Slide[]>([]), looked = ref(false), online = ref(false), lifted = ref<string | null>(null), names = ref<string[]>([])
const viewer = useTemplateRef<InstanceType<typeof PhotoViewer>>('viewer'), page = useTemplateRef<HTMLElement>('page'), cols = ref(6), rowH = ref(130)
let ro: ResizeObserver | undefined
/** Hỏi thẳng máy chủ: navigator.onLine vẫn báo có mạng khi wifi không ra được Internet */
const back = async () => { online.value = await fetch('/api/me', { signal: AbortSignal.timeout(6000) }).then(r => r.ok, () => false) }
onMounted(async () => {
  void back(); addEventListener('online', back); addEventListener('offline', back)
  ro = new ResizeObserver(([e]) => { const w = e!.contentRect.width; cols.value = w < 760 ? 3 : Math.max(4, Math.floor(w / 190)); rowH.value = Math.round((w / cols.value - 4) * 2 / 3 + 33) }); ro.observe(page.value!)
  try { names.value = JSON.parse(localStorage.getItem('names') ?? '[]') } catch { /* chế độ riêng tư */ }
  items.value = await recentSlides(); looked.value = true
})
onBeforeUnmount(() => { ro?.disconnect(); removeEventListener('online', back); removeEventListener('offline', back) })
</script>

<template>
  <main class="off" :style="{ '--tile-h': `${rowH}px` }">
    <h1>{{ online ? 'Có mạng lại rồi' : 'Chưa kết nối được' }}</h1>
    <p>{{ items.length ? 'Đây là những tấm mở gần đây trên máy này.' : looked ? 'Máy này chưa cất tấm nào. Có mạng, mở vài tấm ra xem thì lần sau mất mạng vẫn xem được.' : 'Đang tìm ảnh cất trên máy' }}</p>
    <!-- tải lại cả trang để lấy dữ liệu mới -->
    <a href="/" class="btn" :class="{ main: online }">Về bàn sáng</a>
    <div ref="page" class="list"><ContactSheet :items="items" :cols="cols" :picking="false" :picked="new Set()" :hidden="lifted" @open="viewer?.open($event)" /></div>
    <PhotoViewer ref="viewer" :items="items" :names="names" back="Đóng ảnh" :origin="() => null" @lifted="lifted = $event" />
  </main>
</template>

<style scoped>
.off { min-height: 100dvh; background: var(--table-light), var(--glass); padding: calc(28px + env(safe-area-inset-top)) var(--gutter) 60px; }
.off p { margin: 6px 0 16px; max-width: 52ch; } .list { margin-top: 24px; }
</style>
