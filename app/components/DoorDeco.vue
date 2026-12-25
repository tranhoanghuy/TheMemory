<script setup lang="ts">
import { memories } from '~/data/reel'

/** Ba tấm phim bày cạnh các trang trước cửa, chỉ hiện trên màn hình rộng */
const deco = [memories[8]!, memories[0]!, memories[13]!]
</script>

<template>
  <div class="deco film-scale" aria-hidden="true"><span v-for="(m, i) in deco" :key="m.id" :class="`d${i}`"><SlideMount :item="m" :sharp="i === 1" /></span></div>
</template>

<style scoped>
.deco { --mm: clamp(3.4px, .42vw, 6.4px); position: relative; height: 80vh; align-self: center; }
.deco span { position: absolute; border-radius: var(--radius-mount); box-shadow: var(--lift-1); } .deco span span { position: static; box-shadow: none; }
.d0 { left: 16%; top: 4%; transform: rotate(-2.6deg); } .d1 { left: 47%; top: 30%; transform: rotate(1.8deg); } .d2 { left: 13%; top: 56%; transform: rotate(1.1deg); }
@media (max-width: 1023px) { .deco { display: none; } }
</style>
