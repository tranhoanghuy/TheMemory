<script setup lang="ts">
import type { LetterInfo } from '#shared/types/api'
// Hộp phim dán kín: chỉ thấy ngày mở và người viết
defineProps<{ letter: LetterInfo, from: string }>()
</script>

<template>
  <div class="can">
    <FilmTin :opens-on="letter.opensOn" shut />
    <p><strong>{{ longDate(letter.opensOn) }}</strong><br>Từ {{ from }}, {{ letter.days ? `còn ${letter.days} ngày` : 'tới ngày mở rồi' }}</p>
    <slot />
  </div>
</template>

<style scoped>
.can { width: 156px; } .can p { margin: 12px 0; font: var(--text-small); } .can strong { font: var(--text-label); }
</style>
