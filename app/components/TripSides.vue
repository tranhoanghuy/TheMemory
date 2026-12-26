<script setup lang="ts">
import type { Memory, Side } from '#shared/types/api'

/** Những lúc cả hai cùng chụp, đặt hai phía cạnh nhau. Người ở ô số 0 luôn nằm bên trái. */
const props = defineProps<{ sides: Side[], names: string[] }>()
const emit = defineEmits<{ open: [id: string, from: HTMLElement] }>()
const rows = computed(() => props.sides.map(s => ({ ...s, two: [s.a, s.b].sort((x, y) => x.by - y.by) })))
const at = (m: Memory) => m.date!.slice(11, 16)
const go = (m: Memory, e: MouseEvent) => emit('open', m.id, (e.currentTarget as HTMLElement).querySelector('img')!)
</script>

<template>
  <section class="sides">
    <h2>Hai phía</h2><p class="soft">{{ sides.length > 1 ? `${sides.length} lúc` : 'Một lúc' }} cả hai cùng đưa máy lên. Tính theo giờ chụp và người đã thêm ảnh.</p>
    <ul tabindex="0" aria-label="Những lúc cả hai cùng chụp">
      <li v-for="s in rows" :key="s.a.id">
        <div class="two"><button v-for="m in s.two" :key="m.id" type="button" :aria-label="`Phía ${names[m.by]}, ${at(m)}. ${altOf(m)}`" @click="go(m, $event)"><img tabindex="-1" :src="m.sm" alt="" loading="lazy" crossorigin="anonymous"><span>{{ names[m.by] }}, {{ at(m) }}</span></button></div>
        <p class="soft">{{ longDate(s.a.date) }}, cách nhau {{ gapText(s.gap) }}</p>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.sides { margin-bottom: 52px; } h2 { font: var(--text-heading); margin-bottom: 4px; } .soft { color: var(--ink-soft); font: var(--text-small); }
ul { display: flex; gap: 20px; margin: 16px calc(-1 * var(--gutter)) 0; padding: 4px var(--gutter) 12px; overflow-x: auto; scroll-snap-type: x proximity; scroll-padding-inline: var(--gutter); } ul:focus-visible { box-shadow: inset 0 0 0 3px var(--ink); }
li { flex: 0 0 min(460px, 86vw); scroll-snap-align: start; } li p { margin-top: 8px; }
.two { display: grid; grid-template-columns: 1fr 1fr; gap: 3px; padding: 3px; background: var(--film); }
button { display: block; min-width: 0; padding: 0; border: 0; background: none; color: #F4EDE6; cursor: pointer; text-align: left; } button:focus-visible { box-shadow: inset 0 0 0 3px #fff, 0 0 0 3px var(--ink); position: relative; }
img { display: block; width: 100%; aspect-ratio: 1; object-fit: cover; outline: 0; } button span { display: block; padding: 6px 8px; font: var(--text-small); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
</style>
