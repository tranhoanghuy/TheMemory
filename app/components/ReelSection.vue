<script setup lang="ts">
import type { Memory } from '#shared/types/api'

/** Một cuộn trong kho. Chiều cao biết trước nên thanh cuộn không nhảy; chỉ tải đoạn gần màn hình. */
const props = defineProps<{ source: Record<string, string>, total: number, cols: number, rowH: number, picking: boolean, picked: Set<string>, hidden: string | null, version: number }>()
const emit = defineEmits<{ open: [id: string, items: Slide[]], pick: [id: string, range: boolean, items: Slide[]], more: [items: Slide[]] }>()

const size = computed(() => Math.min(120, props.cols * Math.max(4, Math.ceil(48 / props.cols))))
const blocks = computed(() => Array.from({ length: Math.ceil(props.total / size.value) }, (_, i) => ({ i, from: i * size.value, n: Math.min(size.value, props.total - i * size.value) })))
const loaded = shallowReactive(new Map<number, Slide[]>())
const near = reactive(new Set<number>()), failed = reactive(new Set<number>())
const busy = new Set<number>()
const all = computed(() => [...loaded].sort((a, b) => a[0] - b[0]).flatMap(b => b[1]))
const height = (n: number) => Math.ceil(n / props.cols) * (props.rowH + 7) - 7

async function load(i: number) {
  if (loaded.has(i) || busy.has(i)) return
  busy.add(i); failed.delete(i)
  const v = props.version, s = size.value
  try {
    const r = await $fetch<{ items: Memory[] }>('/api/memories', { query: { ...props.source, from: i * s, size: s } })
    if (v === props.version && s === size.value) loaded.set(i, r.items.map((m, k) => ({ ...m, no: i * s + k + 1 })))
  }
  catch { failed.add(i) }
  finally { busy.delete(i) }
}
watch(() => [props.version, size.value, JSON.stringify(props.source)], () => { loaded.clear(); busy.clear(); near.forEach(i => void load(i)) })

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
defineExpose({ async everything() { for (const b of blocks.value) await load(b.i); return all.value } })
</script>

<template>
  <div ref="box">
    <div v-for="b in blocks" :key="b.i" :data-b="b.i" class="block" :style="{ height: `${height(b.n)}px` }">
      <ContactSheet v-if="near.has(b.i) && loaded.has(b.i)" :items="loaded.get(b.i)!" :cols="cols" :picking="picking" :picked="picked" :hidden="hidden" @open="open" @pick="(id, r) => emit('pick', id, r, all)" />
      <p v-else-if="failed.has(b.i)" class="oops">Đoạn này chưa tải được. <button type="button" class="btn" @click="load(b.i)">Thử lại</button></p>
    </div>
  </div>
</template>

<style scoped>
.block { margin-bottom: 7px; background: repeating-linear-gradient(var(--glass-dim) 0 var(--tile-h), transparent var(--tile-h) calc(var(--tile-h) + 7px)); }
.oops { background: var(--glass); padding: 16px 0; }
</style>
