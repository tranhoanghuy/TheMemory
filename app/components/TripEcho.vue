<script setup lang="ts">
import type { Echo, Memory, ReelInfo } from '#shared/types/api'

/** Trở lại nơi cũ: lần này đặt cạnh một lần khác, lần sớm hơn nằm trước */
const props = defineProps<{ echo: Echo, reel: ReelInfo }>()
const emit = defineEmits<{ open: [id: string, from: HTMLElement] }>()
const first = computed(() => props.echo.nth === 1)
const word = (n: number) => n === 1 ? 'Lần đầu' : `Lần thứ ${n}`
const cols = computed(() => {
  const here = { key: 'here', reel: props.reel, photos: props.echo.here, name: word(props.echo.nth), far: false }, there = { key: 'there', reel: props.echo.other, photos: props.echo.there, name: word(first.value ? props.echo.times : 1), far: true }
  return first.value ? [here, there] : [there, here]
})
const say = computed(() => {
  const [a, b] = cols.value.map(c => new Date(`${c.reel.first!.slice(0, 10)}T00:00:00Z`)) as [Date, Date]
  let m = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + b.getUTCMonth() - a.getUTCMonth()
  if (b.getUTCDate() < a.getUTCDate()) m--
  const gap = m < 1 ? `${Math.round((b.getTime() - a.getTime()) / 864e5)} ngày` : [Math.floor(m / 12) && `${Math.floor(m / 12)} năm`, m % 12 && `${m % 12} tháng`].filter(Boolean).join(' ')
  return `${first.value ? 'Hai bạn đã quay lại nơi này' : `Đây là ${word(props.echo.nth).toLowerCase()} tới nơi này`}. Hai lần dưới đây cách nhau ${gap}.`
})
const go = (m: Memory, far: boolean, e: MouseEvent) => far ? void navigateTo({ path: `/chuyen-di/${props.echo.other.id}`, query: { tam: m.id } }) : emit('open', m.id, (e.currentTarget as HTMLElement).querySelector('img')!)
</script>

<template>
  <section class="echo">
    <h2>Trở lại nơi cũ</h2><p class="soft">{{ say }}</p>
    <div class="both">
      <div v-for="c in cols" :key="c.key">
        <h3>{{ c.name }}</h3><p class="soft">{{ [reelTitle(c.reel), reelWhen(c.reel)].filter(Boolean).join(', ') }}</p>
        <div class="few"><button v-for="m in c.photos" :key="m.id" type="button" :aria-label="`${c.name}. ${altOf(m)}. ${caption(m)}`" @click="go(m, c.far, $event)"><img tabindex="-1" :src="m.hi" alt="" loading="lazy" crossorigin="anonymous"></button></div>
        <NuxtLink v-if="c.far" :to="`/chuyen-di/${c.reel.id}`" class="link">Mở chuyến này</NuxtLink>
      </div>
    </div>
  </section>
</template>

<style scoped>
.echo { margin: 64px 0 44px; } h2 { font: var(--text-heading); margin-bottom: 4px; } h3 { font: var(--text-label); } .soft { color: var(--ink-soft); font: var(--text-small); overflow-wrap: anywhere; }
.both { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 24px; margin-top: 20px; max-width: 1080px; }
.few { display: grid; grid-template-columns: repeat(3, 1fr); gap: 3px; margin: 10px 0; padding: 3px; background: var(--film); }
button { display: block; padding: 0; border: 0; background: none; cursor: pointer; } button:first-child { grid-column: 1 / -1; } button:focus-visible { box-shadow: inset 0 0 0 3px #fff, 0 0 0 3px var(--ink); position: relative; }
img { display: block; width: 100%; aspect-ratio: 1; object-fit: cover; outline: 0; } button:first-child img { aspect-ratio: 3 / 2; }
@media (max-width: 760px) { .both { gap: 10px; } }
</style>
