<script setup lang="ts">
import type { Memory } from '#shared/types/api'

/** Một cuộn trong kho. Chiều cao biết trước nên thanh cuộn không nhảy; chỉ tải đoạn gần màn hình. */
const props = defineProps<{ source: Record<string, string>, total: number, cols: number, rowH: number, picking: boolean, picked: Set<string>, hidden: string | null, version: number }>()
const emit = defineEmits<{ open: [id: string, items: Slide[]], pick: [id: string, range: boolean, items: Slide[]], more: [items: Slide[]] }>()

const size = computed(() => Math.min(120, props.cols * Math.max(4, Math.ceil(48 / props.cols))))
const blocks = computed(() => Array.from({ length: Math.ceil(props.total / size.value) }, (_, i) => ({ i, from: i * size.value, n: Math.min(size.value, props.total - i * size.value) })))
const loaded = shallowReactive(new Map<number, Slide[]>())
const near = reactive(new Set<number>()), failed = reactive(new Set<number>())
const busy = new Map<number, Promise<void>>()
const all = computed(() => [...loaded].sort((a, b) => a[0] - b[0]).flatMap(b => b[1]))
const height = (n: number) => Math.ceil(n / props.cols) * (props.rowH + 7) - 7

function load(i: number, again = false) {
  if (loaded.has(i) && !again) return
  if (!busy.has(i)) { const p = fetchBlock(i).finally(() => { if (busy.get(i) === p) busy.delete(i) }); busy.set(i, p) }
  return busy.get(i)
}
async function fetchBlock(i: number) {
  failed.delete(i)
  const v = props.version, s = size.value
  try {
    const r = await $fetch<{ items: Memory[] }>('/api/memories', { query: { ...props.source, from: i * s, size: s } })
    if (v === props.version && s === size.value) loaded.set(i, r.items.map((m, k) => ({ ...m, no: i * s + k + 1 })))
  }
  catch { failed.add(i) }
}
watch([size, () => JSON.stringify(props.source)], () => { loaded.clear(); busy.clear(); failed.clear(); near.forEach(i => void load(i)) })
/* Dữ liệu vừa đổi: đoạn đang thấy giữ hình cũ cho tới khi có hình mới, khỏi chớp trắng */
watch(() => props.version, () => { busy.clear(); failed.clear(); for (const i of [...loaded.keys()]) if (!near.has(i)) loaded.delete(i); near.forEach(i => void load(i, true)) })

/** Mở một tấm: nạp nốt cả cuộn ở phía sau để lướt không bị cụt */
async function open(id: string) {
  emit('open', id, all.value)
  for (const b of blocks.value) if (!loaded.has(b.i)) { await load(b.i); emit('more', all.value) }
}
const box = useTemplateRef<HTMLElement>('box')
let io: IntersectionObserver | undefined
const seen = () => { io?.disconnect(); box.value?.querySelectorAll('[data-b]').forEach(e => io!.observe(e)) }
onMounted(() => {
  io = new IntersectionObserver((list) => {
    for (const e of list) { const i = Number((e.target as HTMLElement).dataset.b); if (e.isIntersecting) { near.add(i); void load(i) } else near.delete(i) }
  }, { rootMargin: '900px 0px' })
  seen()
})
watch(blocks, () => nextTick(seen))
onBeforeUnmount(() => io?.disconnect())
defineExpose({
  /** Sửa tại chỗ một tấm, không tải lại cả đoạn */
  patch(m: Memory) { for (const [i, l] of loaded) if (l.some(v => v.id === m.id)) loaded.set(i, l.map(v => v.id === m.id ? { ...m, no: v.no } : v)) },
  async everything() { for (const b of blocks.value) await load(b.i); return all.value },
})
</script>

<template>
  <div ref="box">
    <div v-for="b in blocks" :key="b.i" :data-b="b.i" class="block" :class="{ wait: !near.has(b.i) || !loaded.has(b.i) }" :style="{ height: `${height(b.n)}px` }">
      <ContactSheet v-if="near.has(b.i) && loaded.has(b.i)" :items="loaded.get(b.i)!" :cols="cols" :picking="picking" :picked="picked" :hidden="hidden" @open="open" @pick="(id, r) => emit('pick', id, r, all)" />
      <p v-else-if="failed.has(b.i)" class="oops">Đoạn này chưa tải được. <button type="button" class="btn" @click="load(b.i)">Thử lại</button></p>
    </div>
  </div>
</template>

<style scoped>
.block { margin-bottom: 7px; } .wait { background: repeating-linear-gradient(var(--glass-dim) 0 var(--tile-h), transparent var(--tile-h) calc(var(--tile-h) + 7px)); }
.oops { background: var(--glass); padding: 16px 0; }
</style>
