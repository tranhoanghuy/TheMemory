<script setup lang="ts">
import type { ReelDay } from '#shared/types/api'

// Mỗi ngày của chuyến đi là một khung trên đoạn phim
defineProps<{ days: ReelDay[], current: string | null, total: number }>()
defineEmits<{ pick: [day: string | null] }>()
const short = (d: string) => `${Number(d.slice(8, 10))}/${Number(d.slice(5, 7))}`
</script>

<template>
  <nav class="strip" aria-label="Các ngày trong chuyến">
    <button type="button" :aria-current="current === null" @click="$emit('pick', null)"><b>Cả chuyến</b><span>{{ total }} tấm</span></button>
    <template v-for="(d, i) in days" :key="d.day ?? 'x'">
      <button v-if="d.day" type="button" :aria-current="current === d.day" :aria-label="`Ngày ${i + 1}, ${longDate(d.day)}, ${d.total} tấm`" @click="$emit('pick', d.day)"><b>Ngày {{ i + 1 }}</b><span>{{ short(d.day) }}, {{ d.total }} tấm</span></button>
    </template>
  </nav>
</template>

<style scoped>
.strip { display: flex; max-width: 100%; overflow-x: auto; scrollbar-width: none; overscroll-behavior-x: contain; background: var(--film); padding: 5px 5px; gap: 3px; border-radius: 1px; }
button { flex: none; min-height: 44px; padding: 3px 12px; border: 0; background: #2a221d; color: #F4EDE6; text-align: left; cursor: pointer; border-radius: 1px; }
b { display: block; font: var(--text-small); font-weight: 600; } span { display: block; font: var(--text-code); color: var(--film-code); font-variant-numeric: tabular-nums; }
button:hover { background: #3a302a; }
button[aria-current="true"] { background: #F4EDE6; color: #15110F; } button[aria-current="true"] span { color: #5b3a10; }
button:focus-visible { box-shadow: inset 0 0 0 3px #fff, inset 0 0 0 5px #15110F; }
</style>
