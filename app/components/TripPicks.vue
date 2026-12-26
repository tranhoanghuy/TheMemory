<script setup lang="ts">
import type { Memory, TripMore } from '#shared/types/api'

/** Tấm của chuyến: mỗi người giữ riêng một tấm, đủ hai thì cùng mở */
const props = defineProps<{ pick: NonNullable<TripMore['pick']>, names: string[], me: 0 | 1 }>()
const emit = defineEmits<{ choose: [], open: [id: string, from: HTMLElement] }>()
const other = computed(() => props.names[1 - props.me]!)
const opened = computed(() => !!props.pick.mine && !!props.pick.theirs)
const same = computed(() => opened.value && props.pick.mine!.id === props.pick.theirs!.id)
/** Bên trái luôn là người ở ô số 0, để hai người nhìn thấy cùng một trang */
const halves = computed(() => [0, 1].map(s => ({ name: props.names[s]!, mine: s === props.me, photo: s === props.me ? props.pick.mine : props.pick.theirs, done: s === props.me ? !!props.pick.mine : props.pick.done })))
const say = computed(() => opened.value
  ? same.value ? 'Hai người chọn cùng một tấm.' : 'Mỗi người nhớ một tấm.'
  : props.pick.mine ? `Đợi ${other.value} chọn. Đủ hai tấm thì cùng mở.` : props.pick.done ? `${other.value} đã chọn rồi. Bạn chọn xong là hai tấm cùng mở.` : 'Mỗi người chọn riêng một tấm nhớ nhất. Đủ hai tấm thì cùng mở.')
const go = (m: Memory, e: MouseEvent) => emit('open', m.id, (e.currentTarget as HTMLElement).querySelector('img')!)
</script>

<template>
  <section class="picks" :class="{ opened }">
    <h2>Tấm của chuyến</h2><p class="soft" role="status">{{ say }}</p>
    <div class="pair" :class="{ same }">
      <figure v-for="h in same ? halves.slice(0, 1) : halves" :key="h.name + h.mine">
        <button v-if="h.photo" type="button" class="frame" @click="go(h.photo, $event)"><img tabindex="-1" :src="h.photo.hi" :alt="altOf(h.photo)" crossorigin="anonymous"></button>
        <div v-else class="frame shut" aria-hidden="true"><i v-if="h.done" /></div>
        <figcaption><strong>{{ same ? names.join(' và ') : h.name }}</strong><span v-if="!opened" class="soft">{{ h.done ? h.mine ? 'Chỉ bạn thấy tấm này' : 'Đã chọn, còn cất kín' : 'Chưa chọn' }}</span></figcaption>
      </figure>
    </div>
    <button v-if="!opened" type="button" class="btn" @click="emit('choose')">{{ pick.mine ? 'Đổi tấm khác' : 'Chọn tấm của bạn' }}</button>
  </section>
</template>

<style scoped>
.picks { margin-bottom: 52px; } h2 { font: var(--text-heading); margin-bottom: 4px; } .soft { color: var(--ink-soft); font: var(--text-small); }
.pair { display: grid; grid-template-columns: repeat(2, minmax(0, 220px)); gap: 16px; margin: 16px 0; } .opened .pair { grid-template-columns: repeat(2, minmax(0, 1fr)); max-width: 960px; } .opened .pair.same { grid-template-columns: minmax(0, 640px); }
figure { margin: 0; } figcaption { margin-top: 8px; font: var(--text-label); } figcaption span { display: block; } strong { font: inherit; overflow-wrap: anywhere; }
.frame { position: relative; display: block; width: 100%; aspect-ratio: 3 / 2; padding: 0; border: 0; background: var(--film); overflow: hidden; } button.frame { cursor: pointer; } .frame:focus-visible { box-shadow: var(--focus); }
.frame img { display: block; width: 100%; height: 100%; object-fit: contain; outline: 0; }
/* Còn kín: khung phim tối, đã chọn thì có dải băng niêm phong */
.shut i { position: absolute; left: 0; right: 0; top: calc(50% - 9px); height: 18px; background: var(--seal); }
@media (prefers-reduced-motion: no-preference) { .opened .frame img { animation: develop 900ms ease-out both; } @keyframes develop { from { opacity: 0; filter: brightness(2.2) contrast(.5); } } }
@media (max-width: 760px) { .pair, .opened .pair { gap: 8px; } }
</style>
