<script setup lang="ts">
import type { LightTable, PhotoViewer } from '#components'

/** Bàn sáng: bày phim, soi, nhấc lên xem. Dùng chung cho trang thật và /demo. */
const props = defineProps<{ items: Slide[], title: string, subtitle: string, storeKey: string, names: string[], me?: 0 | 1, inset?: number }>()
const emit = defineEmits<{ busy: [on: boolean], note: [m: Slide], edit: [m: Slide], intro: [] }>()

const table = useTemplateRef<InstanceType<typeof LightTable>>('table')
const viewer = useTemplateRef<InstanceType<typeof PhotoViewer>>('viewer')
const mode = ref<'table' | 'list'>('table')
const arranging = ref(false)
const lifted = ref<string | null>(null)
const zoom = ref(1)
const theme = ref<'light' | 'dark'>('light')
const touch = ref(false)
const hint = ref(false)

useHead({
  title: () => props.title,
  link: props.items.slice(0, 4).map(m => ({ rel: 'preload' as const, as: 'image' as const, href: m.sm, crossorigin: 'anonymous' as const })),
})
onMounted(() => {
  theme.value = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'
  touch.value = matchMedia('(pointer: coarse)').matches
})

function toggleLight() {
  theme.value = theme.value === 'dark' ? 'light' : 'dark'
  if (theme.value === 'dark') document.documentElement.dataset.theme = 'dark'
  else delete document.documentElement.dataset.theme
  try { localStorage.setItem('light', theme.value) } catch { /* chế độ riêng tư */ }
}
function introDone() {
  emit('intro')
  if (!props.items.length) return
  let known = false
  try { known = !!localStorage.getItem('soi') } catch { /* chế độ riêng tư */ }
  if (known || mode.value !== 'table') return
  hint.value = true
  table.value?.showDemo()
}
function soi() {
  if (!hint.value) return
  hint.value = false
  try { localStorage.setItem('soi', '1') } catch { /* chế độ riêng tư */ }
}
function origin(id: string) {
  if (mode.value === 'table') return table.value?.origin(id) ?? null
  const el = document.querySelector<HTMLElement>(`.list [data-id="${id}"]`)
  if (!el) return null
  el.scrollIntoView({ block: 'nearest', behavior: 'instant' })
  const r = el.getBoundingClientRect()
  return { cx: r.left + r.width / 2, cy: r.top + r.height / 2, w: r.width, h: r.height, tilt: 0, mount: 0 }
}
/** Trả focus về đúng tấm vừa xem, kể cả khi đã lướt sang tấm khác */
async function closed(id: string) {
  await nextTick() // đợi tấm phim hiện lại trên bàn, phần tử đang ẩn không nhận focus
  const el = document.querySelector<HTMLElement>(`[data-id="${id}"]`)
  if (el && (document.activeElement === document.body || document.activeElement?.hasAttribute('data-id'))) el.focus({ preventScroll: true })
}
function swap() {
  arranging.value = false
  const next = async () => { mode.value = mode.value === 'table' ? 'list' : 'table'; await nextTick() }
  if (document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) document.startViewTransition(next)
  else void next()
}
function key(e: KeyboardEvent) {
  if (lifted.value || mode.value !== 'table' || e.ctrlKey || e.metaKey || e.altKey) return
  if (e.key === '+' || e.key === '=') table.value?.zoomBy(1.3)
  else if (e.key === '-') table.value?.zoomBy(1 / 1.3)
  else if (e.key === '0') table.value?.fitAll()
  else if (e.key === 'Escape') arranging.value = false
}
defineExpose({ put: () => viewer.value?.close(), show: (id: string) => viewer.value?.open(id) })
onMounted(() => addEventListener('keydown', key))
onBeforeUnmount(() => removeEventListener('keydown', key))
</script>

<template>
  <main class="fixed inset-0 overflow-clip">
    <LightTable
      v-if="items.length && mode === 'table'" ref="table" :store-key="storeKey" :inset="inset" :items="items" :title="title" :subtitle="subtitle"
      :hidden="lifted" :arranging="arranging" :theme="theme" :quiet="!!lifted"
      @open="viewer?.open($event)" @zoom="zoom = $event" @soi="soi"
    />
    <ReelList v-else-if="items.length" :names="names" :items="items" :title="title" :subtitle="subtitle" :hidden="lifted" @open="viewer?.open($event)" />

    <slot v-if="!items.length" name="empty" />
    <div class="hud top" :class="{ away: lifted }"><slot name="top" /><button type="button" class="btn light" @click="toggleLight">{{ theme === 'dark' ? 'Bật đèn bàn' : 'Vào phòng tối' }}</button></div>
    <div v-if="$slots.days && items.length" class="hud days" :class="{ away: lifted }"><slot name="days" /></div>
    <p v-if="hint && mode === 'table'" class="hint">{{ touch ? 'Nhấn giữ lên ảnh để soi. Chạm để nhấc lên.' : 'Rê kính lên ảnh để soi. Bấm để nhấc lên.' }}</p>
    <div v-if="items.length" class="hud bottom" :class="{ away: lifted }">
      <button type="button" class="btn" @click="swap">{{ mode === 'table' ? 'Xem danh sách' : 'Bày lên bàn' }}</button>
      <slot name="bottom" />
      <template v-if="mode === 'table'">
        <button type="button" class="btn" :aria-pressed="arranging" @click="arranging = !arranging">Xếp phim</button>
        <button v-if="arranging" type="button" class="btn" @click="table?.resetSpots()">Trả về chỗ cũ</button>
        <div class="zoom">
          <button type="button" class="btn" aria-label="Thu nhỏ" @click="table?.zoomBy(1 / 1.3)">−</button>
          <output>{{ Math.round(zoom * 100) }}%</output>
          <button type="button" class="btn" aria-label="Phóng to" @click="table?.zoomBy(1.3)">+</button>
          <button type="button" class="btn" @click="table?.fitAll()">Vừa bàn</button>
        </div>
      </template>
    </div>
    <PhotoViewer ref="viewer" :items="items" :names="names" :me="me" :origin="origin" @note="emit('note', $event)" @edit="emit('edit', $event)" @lifted="lifted = $event; emit('busy', !!$event)" @closed="closed" />
    <TableIntro @done="introDone" />
  </main>
</template>

<style scoped>
.hud { position: absolute; left: 0; right: 0; display: flex; align-items: center; gap: 8px; padding: 0 max(var(--gutter), env(safe-area-inset-right)) 0 max(var(--gutter), env(safe-area-inset-left)); z-index: var(--z-nav); pointer-events: none; }
.hud > * { pointer-events: auto; }
.hud { transition: opacity 120ms linear; } .hud.away { opacity: 0; }
.top { top: calc(16px + env(safe-area-inset-top)); } .top .light { margin-left: auto; }
.days { top: calc(72px + env(safe-area-inset-top)); } @media (max-width: 760px) { .days { top: calc(66px + env(safe-area-inset-top)); } }
.bottom { bottom: calc(20px + env(safe-area-inset-bottom)); }
.zoom { margin-left: auto; display: flex; align-items: center; gap: 8px; }
.zoom output { font: var(--text-label); min-width: 3.4em; text-align: center; font-variant-numeric: tabular-nums; background: var(--glass); padding: 4px 0; }
.hint { position: absolute; left: 50%; bottom: calc(84px + env(safe-area-inset-bottom)); transform: translateX(-50%); z-index: var(--z-nav); background: var(--ink); color: var(--glass); font: var(--text-label); padding: 10px 16px; border-radius: var(--radius-control); pointer-events: none; width: max-content; max-width: calc(100% - 32px); text-align: center; }
/* Điện thoại đã có chụm để zoom, chỉ cần nút Vừa bàn */
@media (max-width: 760px) { .zoom > :not(:last-child) { display: none; } .hud { padding-inline: 12px; } .hud .btn { padding: 0 12px; } }
</style>
