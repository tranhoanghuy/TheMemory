<script setup lang="ts">
import type { ReelInfo } from '#shared/types/api'

/** Thanh thời gian dọc: chạm, kéo hoặc dùng phím mũi tên để tới bất kỳ tháng nào. Độ dài mỗi tháng theo số tấm. */
const props = defineProps<{ reels: ReelInfo[] }>()
const stops = computed(() => {
  const by = [...Map.groupBy(props.reels, r => r.last?.slice(0, 7) ?? '')], all = props.reels.reduce((a, r) => a + r.total, 0)
  let sum = 0
  return by.map(([key, l]) => { const from = sum / all; sum += l.reduce((a, r) => a + r.total, 0); return { key, id: l[0]!.id, from, text: key ? `Tháng ${Number(key.slice(5))}, ${key.slice(0, 4)}` : 'Chưa rõ ngày' } })
})
const el = useTemplateRef<HTMLElement>('el'), at = ref(0), held = ref(false), high = ref(600)
const now = computed(() => stops.value[Math.min(at.value, stops.value.length - 1)]!)
/** Nhãn năm, bỏ bớt khi quá sát nhau */
const years = computed(() => { let last = -99, seen = ''; return stops.value.filter((s) => { const y = s.key.slice(0, 4), top = s.from * high.value; if (!y || y === seen || top - last < 24) return false; seen = y; last = top; return true }) })
const go = (i: number) => { at.value = clamp(i, 0, stops.value.length - 1); document.getElementById(`r-${now.value.id}`)?.scrollIntoView({ block: 'start', behavior: 'instant' }) }

let rest = 0
function aim(e: PointerEvent) {
  const r = el.value!.getBoundingClientRect(), f = clamp((e.clientY - r.top) / r.height, 0, 1)
  at.value = Math.max(0, stops.value.findLastIndex(s => s.from <= f))
  clearTimeout(rest); rest = window.setTimeout(() => go(at.value), 110) // đang kéo nhanh thì chưa tải những tháng lướt qua
}
function down(e: PointerEvent) { held.value = true; el.value!.setPointerCapture(e.pointerId); aim(e) }
function up() { if (!held.value) return; held.value = false; clearTimeout(rest); go(at.value) }
function key(e: KeyboardEvent) {
  const to = ({ ArrowDown: at.value + 1, ArrowRight: at.value + 1, ArrowUp: at.value - 1, ArrowLeft: at.value - 1, PageDown: at.value + 12, PageUp: at.value - 12, Home: 0, End: stops.value.length - 1 } as Record<string, number>)[e.key]
  if (to !== undefined) { e.preventDefault(); go(to) }
}
let frame = 0
function follow() {
  if (frame || held.value) return
  frame = requestAnimationFrame(() => {
    frame = 0
    let a = 0, b = stops.value.length - 1
    const line = el.value!.getBoundingClientRect().top + 88
    while (a < b) { const m = (a + b + 1) >> 1, top = document.getElementById(`r-${stops.value[m]!.id}`)?.getBoundingClientRect().top ?? Infinity; if (top <= line) a = m; else b = m - 1 }
    at.value = a
  })
}
let ro: ResizeObserver | undefined
onMounted(() => { addEventListener('scroll', follow, { passive: true }); ro = new ResizeObserver(([e]) => { high.value = e!.contentRect.height }); ro.observe(el.value!); follow() })
onBeforeUnmount(() => { removeEventListener('scroll', follow); ro?.disconnect(); clearTimeout(rest); cancelAnimationFrame(frame) })
</script>

<template>
  <div
    ref="el" class="when" :class="{ held }" role="slider" tabindex="0" aria-orientation="vertical" aria-label="Tới tháng" aria-valuemin="1" :aria-valuemax="stops.length" :aria-valuenow="at + 1" :aria-valuetext="now.text"
    @pointerdown="down" @pointermove="held && aim($event)" @pointerup="up" @pointercancel="up" @keydown="key"
  >
    <span v-for="y in years" :key="y.key" class="year" aria-hidden="true" :style="{ top: `${y.from * 100}%` }">{{ y.key.slice(0, 4) }}</span>
    <i aria-hidden="true" :style="{ top: `${now.from * 100}%` }"><b>{{ now.text }}</b></i>
  </div>
</template>

<style scoped>
.when { position: fixed; right: env(safe-area-inset-right); top: calc(92px + max(var(--bar), env(safe-area-inset-top))); bottom: calc(28px + var(--nav)); width: 44px; z-index: var(--z-lifted); cursor: ns-resize; touch-action: none; user-select: none; -webkit-user-select: none; }
.when:focus-visible { box-shadow: var(--focus); }
.year { position: absolute; right: 0; z-index: 1; margin-top: 5px; padding: 1px 8px 1px 4px; background: var(--glass); font: var(--text-small); font-size: .75rem; line-height: 1; color: var(--ink-soft); font-variant-numeric: tabular-nums; }
i { position: absolute; right: 0; width: 44px; height: 3px; margin-top: -2px; background: var(--wax); }
b { position: absolute; right: 48px; top: 50%; transform: translateY(-50%); padding: 8px 12px; background: var(--ink); color: var(--glass); font: var(--text-label); font-style: normal; white-space: nowrap; border-radius: var(--radius-control); opacity: 0; pointer-events: none; }
.held b, .when:focus-visible b { opacity: 1; } .held { z-index: var(--z-nav); }
@media (hover: hover) { .when:hover b { opacity: 1; } }
</style>
